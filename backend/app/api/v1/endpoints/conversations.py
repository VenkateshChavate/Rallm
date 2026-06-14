from fastapi import APIRouter, HTTPException, Depends, Query
from datetime import datetime
from bson import ObjectId
from typing import List, Optional

from app.schemas.schemas import (
    ConversationCreate, ConversationUpdate, ConversationResponse, MessageResponse
)
from app.core.security import get_current_user
from app.db.mongodb import get_database

router = APIRouter(prefix="/conversations", tags=["Conversations"])


def serialize_conversation(conv: dict) -> dict:
    return {
        "id": str(conv["_id"]),
        "title": conv["title"],
        "model": conv.get("model", "qwen2.5"),
        "user_id": str(conv["user_id"]),
        "message_count": conv.get("message_count", 0),
        "is_archived": conv.get("is_archived", False),
        "created_at": conv["created_at"],
        "updated_at": conv["updated_at"],
    }


def serialize_message(msg: dict) -> dict:
    return {
        "id": str(msg["_id"]),
        "conversation_id": str(msg["conversation_id"]),
        "role": msg["role"],
        "content": msg["content"],
        "metadata": msg.get("metadata"),
        "created_at": msg["created_at"],
    }


@router.get("", response_model=List[ConversationResponse])
async def list_conversations(
    archived: bool = False,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    db = await get_database()
    query = {"user_id": current_user["_id"], "is_archived": archived}
    if search:
        query["title"] = {"$regex": search, "$options": "i"}

    cursor = db.conversations.find(query).sort("updated_at", -1).skip(skip).limit(limit)
    conversations = await cursor.to_list(length=limit)
    return [serialize_conversation(c) for c in conversations]


@router.post("", response_model=ConversationResponse, status_code=201)
async def create_conversation(data: ConversationCreate, current_user: dict = Depends(get_current_user)):
    db = await get_database()
    now = datetime.utcnow()
    doc = {
        "title": data.title,
        "model": data.model or "qwen2.5",
        "user_id": current_user["_id"],
        "message_count": 0,
        "is_archived": False,
        "created_at": now,
        "updated_at": now,
    }
    result = await db.conversations.insert_one(doc)
    doc["_id"] = result.inserted_id
    return serialize_conversation(doc)


@router.get("/{conversation_id}", response_model=ConversationResponse)
async def get_conversation(conversation_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_database()
    conv = await db.conversations.find_one({
        "_id": ObjectId(conversation_id),
        "user_id": current_user["_id"]
    })
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return serialize_conversation(conv)


@router.put("/{conversation_id}", response_model=ConversationResponse)
async def update_conversation(
    conversation_id: str,
    data: ConversationUpdate,
    current_user: dict = Depends(get_current_user)
):
    db = await get_database()
    update = {k: v for k, v in data.dict().items() if v is not None}
    update["updated_at"] = datetime.utcnow()

    result = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": current_user["_id"]},
        {"$set": update},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return serialize_conversation(result)


@router.delete("/{conversation_id}")
async def delete_conversation(conversation_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_database()
    result = await db.conversations.delete_one({
        "_id": ObjectId(conversation_id),
        "user_id": current_user["_id"]
    })
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await db.messages.delete_many({"conversation_id": ObjectId(conversation_id)})
    return {"message": "Conversation deleted"}


@router.get("/{conversation_id}/messages", response_model=List[MessageResponse])
async def get_messages(
    conversation_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: dict = Depends(get_current_user)
):
    db = await get_database()
    conv = await db.conversations.find_one({
        "_id": ObjectId(conversation_id),
        "user_id": current_user["_id"]
    })
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    cursor = db.messages.find({"conversation_id": ObjectId(conversation_id)}).sort("created_at", 1).skip(skip).limit(limit)
    messages = await cursor.to_list(length=limit)
    return [serialize_message(m) for m in messages]
