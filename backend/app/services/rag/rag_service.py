"""
Production-grade RAG pipeline.

Pipeline:
  query → query rewrite/expand → parallel web search
        → scrape top URLs → clean & deduplicate
        → recursive chunk → BGE embed → Qdrant upsert
        → vector retrieval (3× top-k) → cross-encoder rerank
        → source-numbered context dict  → LLM
"""

import httpx
import asyncio
import hashlib
import logging
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import trafilatura
from bs4 import BeautifulSoup
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams

from app.core.config import settings

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 1536  # gemini-embedding-001 via FreeLLMAPI

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_BOILERPLATE_RE = re.compile(
    r"(cookie\s*policy|privacy\s*policy|terms\s*(of\s*)?(use|service)|"
    r"all\s*rights\s*reserved|subscribe\s*to\s*(our\s*)?newsletter|"
    r"sign\s*(up|in)\s*(for|to)|advertisement|share\s*this\s*article)",
    re.I,
)
_WHITESPACE_RE = re.compile(r"\n{3,}")
_SPACE_RE = re.compile(r" {2,}")


def _domain(url: str) -> str:
    try:
        return urlparse(url).netloc.replace("www.", "")
    except Exception:
        return url


def _content_hash(text: str) -> str:
    return hashlib.md5(text[:200].encode()).hexdigest()


# ---------------------------------------------------------------------------
# Main service
# ---------------------------------------------------------------------------

class RAGService:
    def __init__(self) -> None:
        self.qdrant: Optional[QdrantClient] = None
        self._ready = False
        self._seen_hashes: set = set()       # session-level dedup

    # ------------------------------------------------------------------ init

    async def initialize(self) -> None:
        if self._ready:
            return
        try:
            logger.info("Initialising RAG service …")
            self.qdrant = QdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT)
            await self._ensure_collection()
            self._ready = True
            logger.info("RAG service ready.")
        except Exception as exc:
            logger.error("RAG init failed: %s", exc)

    async def _ensure_collection(self) -> None:
        names = [c.name for c in self.qdrant.get_collections().collections]
        if settings.QDRANT_COLLECTION not in names:
            self.qdrant.create_collection(
                collection_name=settings.QDRANT_COLLECTION,
                vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
            )
            logger.info("Created Qdrant collection '%s'", settings.QDRANT_COLLECTION)

    # --------------------------------------------------------- query rewrite

    async def rewrite_query(self, query: str, history: List[Dict]) -> Tuple[str, List[str]]:
        """
        Return (best_search_query, [sub_queries]).
        Uses simple heuristics – no extra LLM call needed for most queries.
        """
        # Strip conversational filler
        clean = re.sub(
            r"^(can you |please |could you |tell me |what is |explain |"
            r"how (do|does|to|can) |why (is|are|does) )",
            "",
            query.strip(),
            flags=re.I,
        ).strip()

        # Resolve pronouns with last assistant message context
        last_topic = ""
        for m in reversed(history):
            if m.get("role") == "assistant":
                # grab first noun-phrase-ish chunk
                words = m["content"].split()[:8]
                last_topic = " ".join(words)
                break

        if re.match(r"^(it|this|that|they|those|these|he|she)\b", clean, re.I) and last_topic:
            clean = f"{last_topic} – {clean}"

        # Build sub-queries for compound questions
        sub_queries: List[str] = []
        if " and " in clean.lower() and len(clean) > 60:
            parts = re.split(r"\s+and\s+", clean, maxsplit=1, flags=re.I)
            sub_queries = [p.strip() for p in parts if len(p.strip()) > 10]

        primary = clean if clean else query
        return primary, sub_queries

    # -------------------------------------------------------------- search

    async def search_web(self, query: str, num_results: int = 8) -> List[Dict]:
        try:
            async with httpx.AsyncClient(timeout=12) as client:
                resp = await client.get(
                    f"{settings.SEARXNG_URL}/search",
                    params={
                        "q": query,
                        "format": "json",
                        "engines": "google,bing,duckduckgo,brave",
                        "language": "en",
                    },
                )
                if resp.status_code == 200:
                    results = resp.json().get("results", [])
                    # Filter out low-quality domains
                    filtered = [
                        r for r in results
                        if r.get("url") and not any(
                            bad in r["url"]
                            for bad in ["reddit.com/r/", "quora.com", "pinterest.com",
                                        "youtube.com", "facebook.com", "instagram.com"]
                        )
                    ]
                    return filtered[:num_results]
        except Exception as exc:
            logger.error("Web search error: %s", exc)
        return []

    # -------------------------------------------------------------- scrape

    async def scrape_url(self, url: str) -> Optional[Dict]:
        """Returns {url, title, content, domain} or None."""
        try:
            async with httpx.AsyncClient(
                timeout=15,
                follow_redirects=True,
                headers={
                    "User-Agent": (
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                        "AppleWebKit/537.36 Chrome/120.0 Safari/537.36"
                    )
                },
            ) as client:
                resp = await client.get(url)
                if resp.status_code != 200:
                    return None
                html = resp.text

            # --- trafilatura (best for articles) ---
            content = trafilatura.extract(
                html,
                include_comments=False,
                include_tables=True,
                no_fallback=False,
                favor_precision=True,
            )

            # --- BeautifulSoup fallback ---
            if not content or len(content) < 150:
                soup = BeautifulSoup(html, "lxml")
                for tag in soup(
                    ["script", "style", "nav", "footer", "header",
                     "aside", "form", "noscript", "svg", "iframe"]
                ):
                    tag.decompose()
                content = soup.get_text(separator="\n")

            if not content:
                return None

            cleaned = self._clean_text(content)
            if len(cleaned) < 100:
                return None

            # Extract title
            soup2 = BeautifulSoup(html, "lxml")
            title_tag = soup2.find("title")
            title = title_tag.get_text().strip() if title_tag else _domain(url)
            title = title.split("|")[0].split("–")[0].strip()

            return {"url": url, "title": title, "content": cleaned, "domain": _domain(url)}

        except Exception as exc:
            logger.debug("Scrape failed %s: %s", url, exc)
            return None

    def _clean_text(self, text: str) -> str:
        # Remove boilerplate lines
        lines = text.split("\n")
        good = []
        for line in lines:
            line = line.strip()
            if len(line) < 25:
                continue
            if _BOILERPLATE_RE.search(line):
                continue
            good.append(line)
        text = "\n".join(good)
        text = _WHITESPACE_RE.sub("\n\n", text)
        text = _SPACE_RE.sub(" ", text)
        return text.strip()

    # -------------------------------------------------------------- chunk

    def chunk_text(self, text: str, source_url: str = "") -> List[Dict]:
        """Recursive sentence-aware chunking. Returns list of {text, source}."""
        # Split on paragraph boundaries first
        paragraphs = re.split(r"\n{2,}", text)
        chunks: List[Dict] = []
        buffer = ""

        for para in paragraphs:
            para = para.strip()
            if not para:
                continue
            if len(buffer.split()) + len(para.split()) <= settings.CHUNK_SIZE:
                buffer = (buffer + "\n\n" + para).strip()
            else:
                if buffer:
                    chunks.append({"text": buffer, "source": source_url})
                buffer = para

            # If buffer is over limit, force-split at sentence boundary
            if len(buffer.split()) > settings.CHUNK_SIZE:
                sentences = re.split(r"(?<=[.!?])\s+", buffer)
                sub_buf = ""
                for sent in sentences:
                    if len(sub_buf.split()) + len(sent.split()) <= settings.CHUNK_SIZE:
                        sub_buf = (sub_buf + " " + sent).strip()
                    else:
                        if sub_buf:
                            chunks.append({"text": sub_buf, "source": source_url})
                        sub_buf = sent
                if sub_buf:
                    buffer = sub_buf
                else:
                    buffer = ""

        if buffer:
            chunks.append({"text": buffer, "source": source_url})

        # Add overlap: prepend last ~2 sentences of previous chunk to next
        overlapped: List[Dict] = []
        for i, chunk in enumerate(chunks):
            if i > 0 and settings.CHUNK_OVERLAP > 0:
                prev_sentences = re.split(r"(?<=[.!?])\s+", chunks[i - 1]["text"])
                overlap_text = " ".join(prev_sentences[-2:])
                chunk = {"text": overlap_text + " " + chunk["text"], "source": chunk["source"]}
            overlapped.append(chunk)

        return overlapped

    # ---------------------------------------------------------- embeddings

    async def embed(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        headers = {"Content-Type": "application/json"}
        if getattr(settings, "FREELLMAPI_KEY", None):
            headers["Authorization"] = f"Bearer {settings.FREELLMAPI_KEY}"
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{settings.LLM_BASE_URL}/v1/embeddings",
                    json={"model": "text-embedding-3-small", "input": texts},
                    headers=headers,
                )
                data = resp.json()
                return [d["embedding"] for d in data["data"]]
        except Exception as exc:
            logger.error("Embedding error: %s", exc)
            return []

    # ---------------------------------------------------------------- store

    async def store_chunks(self, chunks: List[Dict]) -> None:
        if not self.qdrant or not chunks:
            return
        # Dedup by content hash
        unique = []
        for c in chunks:
            h = _content_hash(c["text"])
            if h not in self._seen_hashes:
                self._seen_hashes.add(h)
                unique.append(c)

        if not unique:
            return

        try:
            embeddings = await self.embed([c["text"] for c in unique])
            points = [
                PointStruct(
                    id=str(uuid.uuid4()),
                    vector=emb,
                    payload={"text": c["text"], "source": c["source"]},
                )
                for c, emb in zip(unique, embeddings)
            ]
            self.qdrant.upsert(collection_name=settings.QDRANT_COLLECTION, points=points)
        except Exception as exc:
            logger.error("Qdrant upsert error: %s", exc)

    # ------------------------------------------------------------ retrieve

    async def retrieve(self, query: str, top_k: int = None) -> List[Dict]:
        if not self.qdrant:
            return []
        k = top_k or settings.TOP_K_RESULTS
        try:
            embeddings = await self.embed([query])
            if not embeddings:
                return []
            qvec = embeddings[0]
            hits = self.qdrant.search(
                collection_name=settings.QDRANT_COLLECTION,
                query_vector=qvec,
                limit=k * 4,
            )
            if not hits:
                return []

            candidates = [
                {"text": h.payload["text"], "source": h.payload.get("source", ""), "vec_score": h.score}
                for h in hits
            ]

            # Return top-k, removing near-duplicate text
            seen: set = set()
            result = []
            for c in candidates:
                h = _content_hash(c["text"])
                if h not in seen:
                    seen.add(h)
                    result.append(c)
                if len(result) >= k:
                    break
            return result

        except Exception as exc:
            logger.error("Retrieval error: %s", exc)
            return []

    # ------------------------------------------------------- full pipeline

    async def run_pipeline(self, query: str, history: List[Dict] = None) -> Dict[str, Any]:
        await self.initialize()
        history = history or []

        # 1. Rewrite query
        search_query, sub_queries = await self.rewrite_query(query, history)
        logger.info("Search query: '%s'  sub-queries: %s", search_query, sub_queries)

        # 2. Search (primary only — sub-queries disabled to minimize latency)
        all_search_coros = [self.search_web(search_query)]
        search_results_list = await asyncio.gather(*all_search_coros)

        # Merge & deduplicate by URL
        seen_urls: set = set()
        merged_results: List[Dict] = []
        for results in search_results_list:
            for r in results:
                if r.get("url") and r["url"] not in seen_urls:
                    seen_urls.add(r["url"])
                    merged_results.append(r)

        # 3. Scrape top URLs in parallel (max 2 — reduced for latency)
        scrape_tasks = [self.scrape_url(r["url"]) for r in merged_results[:5]]
        scraped_pages = await asyncio.gather(*scrape_tasks, return_exceptions=True)

        sources: List[Dict] = []
        all_chunks: List[Dict] = []

        for page in scraped_pages:
            if not isinstance(page, dict):
                continue
            chunks = self.chunk_text(page["content"], source_url=page["url"])
            all_chunks.extend(chunks)
            sources.append({"url": page["url"], "title": page["title"], "domain": page["domain"]})

        # 4. Store embeddings
        await self.store_chunks(all_chunks)

        # 5. Retrieve & rerank
        context = await self.retrieve(query)

        # 6. Attach source index to each context chunk (for citation)
        url_to_idx: Dict[str, int] = {s["url"]: i + 1 for i, s in enumerate(sources)}
        for c in context:
            c["source_index"] = url_to_idx.get(c["source"], 0)

        # Fallback: if vector retrieval returned nothing, use raw chunks directly
        if not context and all_chunks:
            logger.warning("Vector retrieval returned nothing — using raw chunks as fallback")
            context = []
            for chunk in all_chunks[:10]:
                chunk["source_index"] = url_to_idx.get(chunk["source"], 1)
                context.append(chunk)

        return {
            "context": context,
            "sources": sources,
            "search_query": search_query,
        }


rag_service = RAGService()