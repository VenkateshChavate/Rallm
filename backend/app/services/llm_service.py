"""
Ollama LLM service with Perplexity-grade prompt engineering.

Key design decisions
─────────────────────
1. Rich system prompt that instructs the model to:
   - think step-by-step before answering
   - use inline [N] citations tied to numbered sources
   - structure the answer (direct answer → explanation → caveats)
   - admit uncertainty honestly

2. Context is presented as a numbered reference list so the
   model can cite precisely.

3. Conversation history is trimmed intelligently: full recent
   messages, then truncated older ones so the context window
   is not wasted.
"""

import json
import logging
from typing import AsyncGenerator, Dict, List, Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Prompt templates
# ---------------------------------------------------------------------------

_SYSTEM_BASE = """\
You are a highly capable AI research assistant, similar to Perplexity AI.
Your goal is to give accurate, well-structured, cited answers.

CORE RULES
──────────
1. THINK before answering. Reason through the question silently, then write your answer.
2. CITE every factual claim with an inline superscript like [1], [2], etc., \
   corresponding to the numbered sources in SOURCES below.
3. STRUCTURE your answer:
   • Lead with a direct, 1-2 sentence answer to the question.
   • Follow with explanation, evidence, and nuance.
   • End with a brief "Key Takeaway" if the topic warrants it.
4. ADMIT uncertainty. If you are unsure, say so. Never fabricate facts.
5. USE MARKDOWN: headers (##), bold for key terms, bullet lists, code blocks \
   with language tags, and tables where they help.
6. STAY CONCISE yet complete. Avoid padding or repetition.
7. For code questions: provide working, commented code with explanation.\
"""

_SYSTEM_WITH_SOURCES = """\
{base}

You are operating in STRICT GROUNDING MODE.
Your ONLY job is to read the CONTEXT FROM SOURCES below and the user's question, \
then organize, summarize, and format that retrieved information into a clear answer.

STRICT RULES
─────────────
- Use ONLY information present in CONTEXT FROM SOURCES. Do NOT add facts, figures, \
dates, or claims from your own training knowledge.
- If the sources don't fully answer the question, say explicitly what is missing — \
do not fill gaps from memory.
- CITE every sentence or claim with [N] matching the SOURCES list.
- Your role is synthesis and formatting (organizing, summarizing, structuring with \
markdown), not independent reasoning or knowledge generation.

SOURCES (cite as [N])
──────────────────────
{source_list}

CONTEXT FROM SOURCES
──────────────────────
{context_blocks}

Remember: cite every factual claim with [N]. \
If multiple sources support a claim, cite all of them, e.g. [1][3].\
"""

_SYSTEM_NO_SOURCES = """\
{base}

No live web sources were retrieved for this query (web search may be unavailable). \
Answer the question using your own knowledge as best you can, \
and briefly mention that this answer is not based on live web results.\
"""


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class LLMService:
    def __init__(self) -> None:
        self.base_url = settings.LLM_BASE_URL

    # ------------------------------------------------------- prompt builder

    def build_messages(
        self,
        query: str,
        context: List[Dict],
        sources: List[Dict],
        history: List[Dict],
    ) -> List[Dict]:
        """
        Assemble the full message list for the Ollama /api/chat endpoint.

        context  – list of {text, source, source_index}  from RAG
        sources  – list of {url, title, domain}
        history  – prior conversation turns [{role, content}, …]
        """

        # ── Build source list ──────────────────────────────────────────────
        if sources and context:
            source_lines = "\n".join(
                f"[{i + 1}] {s.get('title', s['url'])} — {s['domain']} — {s['url']}"
                for i, s in enumerate(sources)
            )

            # Group context chunks by source index for readability
            grouped: Dict[int, List[str]] = {}
            for c in context:
                idx = c.get("source_index", 0)
                grouped.setdefault(idx, []).append(c["text"])

            context_blocks_parts = []
            for idx in sorted(grouped.keys()):
                header = f"[{idx}]" if idx > 0 else "[supplementary]"
                combined = " … ".join(grouped[idx][:3])   # max 3 chunks/source
                # Trim to ~600 words to stay within context window
                words = combined.split()
                if len(words) > 600:
                    combined = " ".join(words[:600]) + " …"
                context_blocks_parts.append(f"{header}\n{combined}")

            context_blocks = "\n\n".join(context_blocks_parts)

            system_content = _SYSTEM_WITH_SOURCES.format(
                base=_SYSTEM_BASE,
                source_list=source_lines,
                context_blocks=context_blocks,
            )
        else:
            system_content = _SYSTEM_NO_SOURCES.format(base=_SYSTEM_BASE)

        messages: List[Dict] = [{"role": "system", "content": system_content}]

        # ── Add trimmed history ────────────────────────────────────────────
        # Keep last 6 turns verbatim; summarise older ones with a note
        relevant = [m for m in history if m.get("role") in ("user", "assistant")]
        if len(relevant) > 12:
            older = relevant[:-12]
            summary_note = (
                f"[Earlier conversation ({len(older)} messages) omitted for brevity. "
                "Continue naturally from the recent context below.]"
            )
            messages.append({"role": "system", "content": summary_note})
            relevant = relevant[-12:]

        messages.extend({"role": m["role"], "content": m["content"]} for m in relevant)

        # ── Current query ──────────────────────────────────────────────────
        messages.append({"role": "user", "content": query})
        return messages

    # ---------------------------------------------------- streaming output

    async def stream(
        self,
        messages: List[Dict],
        model: str = None,
    ) -> AsyncGenerator[str, None]:
        model = model or settings.LLM_MODEL
        payload = {
            "model": model,
            "messages": messages,
            "stream": True,
            "temperature": 0.35,
            "top_p": 0.9,
            "max_tokens": 800,
        }
        headers = {"Content-Type": "application/json"}
        if getattr(settings, "FREELLMAPI_KEY", None):
            headers["Authorization"] = f"Bearer {settings.FREELLMAPI_KEY}"
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                async with client.stream(
                    "POST", f"{self.base_url}/v1/chat/completions",
                    json=payload, headers=headers,
                ) as resp:
                    async for line in resp.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue
                        data_str = line[len("data: "):].strip()
                        if data_str == "[DONE]":
                            break
                        try:
                            data = json.loads(data_str)
                            delta = data["choices"][0].get("delta", {})
                            token = delta.get("content", "")
                            if token:
                                yield token
                        except (json.JSONDecodeError, KeyError, IndexError):
                            continue
        except httpx.ConnectError:
            yield (
                "\n\n> ⚠️ **Could not reach the LLM API.**  \n"
                f"> Make sure FreeLLMAPI is running at `{self.base_url}`."
            )
        except Exception as exc:
            logger.error("LLM stream error: %s", exc)
            yield f"\n\n> ⚠️ **LLM error:** {exc}"

    # ------------------------------------------------------ non-streaming

    async def complete(self, messages: List[Dict], model: str = None) -> str:
        model = model or settings.LLM_MODEL
        headers = {"Content-Type": "application/json"}
        if getattr(settings, "FREELLMAPI_KEY", None):
            headers["Authorization"] = f"Bearer {settings.FREELLMAPI_KEY}"
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                resp = await client.post(
                    f"{self.base_url}/v1/chat/completions",
                    json={
                        "model": model,
                        "messages": messages,
                        "stream": False,
                        "temperature": 0.35,
                        "top_p": 0.9,
                    },
                    headers=headers,
                )
                return resp.json()["choices"][0]["message"]["content"]
        except Exception as exc:
            logger.error("LLM complete error: %s", exc)
            return "Error: could not reach the LLM service."

    # --------------------------------------------------------- model list

    async def list_models(self) -> List[str]:
        headers = {}
        if getattr(settings, "FREELLMAPI_KEY", None):
            headers["Authorization"] = f"Bearer {settings.FREELLMAPI_KEY}"
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.get(f"{self.base_url}/v1/models", headers=headers)
                return [m["id"] for m in resp.json().get("data", [])]
        except Exception:
            return [settings.LLM_MODEL]


llm_service = LLMService()