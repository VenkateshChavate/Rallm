"""
Chat endpoints — streaming and regenerate.

Flow per request
────────────────
1. Resolve / create conversation
2. Save user message to MongoDB
3. Load conversation history
4. Run RAG pipeline  (search → scrape → embed → retrieve)
5. Build Perplexity-style prompt
6. Stream Ollama tokens to client via Server-Sent Events
7. Persist assistant message + update conversation metadata
"""

import json
import logging
from datetime import datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.core.config import settings
from app.core.security import get_current_user
from app.db.mongodb import get_database
from app.schemas.schemas import ChatRequest
from app.services.llm_service import llm_service
from app.services.rag.rag_service import rag_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/chat", tags=["Chat"])


# ─────────────────────────────────────────────── helpers ──

def _sse(data: dict) -> str:
    return f"data: {json.dumps(data)}\n\n"


async def _resolve_conversation(db, user, conversation_id: str | None, first_message: str) -> ObjectId:
    """Return an ObjectId for the conversation, creating one if needed."""
    if conversation_id:
        conv = await db.conversations.find_one(
            {"_id": ObjectId(conversation_id), "user_id": user["_id"]}
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found")
        return ObjectId(conversation_id)

    now = datetime.utcnow()
    title = (first_message[:60] + "…") if len(first_message) > 60 else first_message
    doc = {
        "title": title,
        "model": settings.LLM_MODEL,
        "user_id": user["_id"],
        "message_count": 0,
        "is_archived": False,
        "created_at": now,
        "updated_at": now,
    }
    result = await db.conversations.insert_one(doc)
    return result.inserted_id


async def _load_history(db, conversation_id: ObjectId, limit: int = 20) -> list:
    cursor = (
        db.messages.find({"conversation_id": conversation_id})
        .sort("created_at", 1)
        .limit(limit)
    )
    return await cursor.to_list(length=limit)


# ─────────────────────────────────────────────── /stream ──

@router.post("/stream")
async def chat_stream(request: ChatRequest, current_user: dict = Depends(get_current_user)):
    db = await get_database()

    async def generate():
        # ── 1. Conversation ──────────────────────────────────────────────
        try:
            conv_id = await _resolve_conversation(
                db, current_user, request.conversation_id, request.message
            )
        except HTTPException as exc:
            yield _sse({"type": "error", "message": exc.detail})
            return

        yield _sse({"type": "conversation_id", "conversation_id": str(conv_id)})

        # ── 2. Save user message ─────────────────────────────────────────
        await db.messages.insert_one({
            "conversation_id": conv_id,
            "role": "user",
            "content": request.message,
            "created_at": datetime.utcnow(),
        })

        # ── 3. Load history ──────────────────────────────────────────────
        history = await _load_history(db, conv_id)
        history_dicts = [{"role": h["role"], "content": h["content"]} for h in history[:-1]]

        # ── 4. RAG pipeline ──────────────────────────────────────────────
        context, sources = [], []
        if True:  # RAG is mandatory — every answer must be grounded in search results
            yield _sse({"type": "status", "message": "🔍 Searching the web…"})
            try:
                rag_result = await rag_service.run_pipeline(request.message, history_dicts)
                context = rag_result.get("context", [])
                sources = rag_result.get("sources", [])
                if sources:
                    yield _sse({"type": "sources", "sources": sources})
                yield _sse({"type": "status", "message": "✍️ Generating answer…"})
            except Exception as exc:
                logger.error("RAG pipeline error: %s", exc)
                yield _sse({"type": "status", "message": "⚠️ Web search unavailable — using model knowledge."})

        # ── 5. Build prompt ──────────────────────────────────────────────
        messages = llm_service.build_messages(
            query=request.message,
            context=context,
            sources=sources,
            history=history_dicts,
        )

        # ── 6. Stream tokens ─────────────────────────────────────────────
        full_response = ""
        try:
            async for token in llm_service.stream(messages, model=settings.LLM_MODEL):
                full_response += token
                yield _sse({"type": "token", "content": token})
        except Exception as exc:
            logger.error("Streaming error: %s", exc)
            yield _sse({"type": "error", "message": str(exc)})

        # ── 7. Persist assistant message ─────────────────────────────────
        if full_response:
            await db.messages.insert_one({
                "conversation_id": conv_id,
                "role": "assistant",
                "content": full_response,
                "metadata": {
                    "sources": sources,
                    "model": settings.LLM_MODEL,
                    "rag_used": True,
                },
                "created_at": datetime.utcnow(),
            })
            await db.conversations.update_one(
                {"_id": conv_id},
                {"$inc": {"message_count": 2}, "$set": {"updated_at": datetime.utcnow()}},
            )

        yield _sse({"type": "done", "conversation_id": str(conv_id)})

    return StreamingResponse(generate(), media_type="text/event-stream")


# ──────────────────────────────────────────── /regenerate ──

@router.post("/regenerate/{conversation_id}")
async def regenerate(conversation_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_database()
    conv = await db.conversations.find_one(
        {"_id": ObjectId(conversation_id), "user_id": current_user["_id"]}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # Find last user message and delete last assistant message
    history = await _load_history(db, ObjectId(conversation_id), limit=50)
    last_user = next((m for m in reversed(history) if m["role"] == "user"), None)
    last_assistant = next((m for m in reversed(history) if m["role"] == "assistant"), None)

    if not last_user:
        raise HTTPException(status_code=400, detail="No user message found")
    if last_assistant:
        await db.messages.delete_one({"_id": last_assistant["_id"]})

    history_without_last_assistant = [
        m for m in history
        if not (last_assistant and m["_id"] == last_assistant["_id"])
    ]

    async def generate():
        yield _sse({"type": "status", "message": "🔄 Regenerating answer…"})

        messages = llm_service.build_messages(
            query=last_user["content"],
            context=[],
            sources=[],
            history=[{"role": m["role"], "content": m["content"]} for m in history_without_last_assistant[:-1]],
        )

        full_response = ""
        async for token in llm_service.stream(messages):
            full_response += token
            yield _sse({"type": "token", "content": token})

        if full_response:
            await db.messages.insert_one({
                "conversation_id": ObjectId(conversation_id),
                "role": "assistant",
                "content": full_response,
                "metadata": {"regenerated": True},
                "created_at": datetime.utcnow(),
            })

        yield _sse({"type": "done", "conversation_id": conversation_id})

    return StreamingResponse(generate(), media_type="text/event-stream")


# ────────────────────────────────────────────────── misc ──

@router.get("/models")
async def list_models(current_user: dict = Depends(get_current_user)):
    models = await llm_service.list_models()
    return {"models": models}