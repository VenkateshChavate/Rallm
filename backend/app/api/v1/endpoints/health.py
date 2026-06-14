from fastapi import APIRouter
from app.db.mongodb import get_database
from app.core.config import settings
import httpx

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("")
async def health():
    return {"status": "ok", "version": settings.APP_VERSION}


@router.get("/ready")
async def readiness():
    """Check all downstream services."""
    checks = {}

    # MongoDB
    try:
        db = await get_database()
        await db.command("ping")
        checks["mongodb"] = "ok"
    except Exception as e:
        checks["mongodb"] = f"error: {e}"

   # LLM (FreeLLMAPI)
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{settings.LLM_BASE_URL}/v1/models")
            checks["llm"] = "ok" if r.status_code == 200 else f"http {r.status_code}"
    except Exception as e:
        checks["llm"] = f"error: {e}"
    # Qdrant
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"http://{settings.QDRANT_HOST}:{settings.QDRANT_PORT}/readyz")
            checks["qdrant"] = "ok" if r.status_code == 200 else f"http {r.status_code}"
    except Exception as e:
        checks["qdrant"] = f"error: {e}"

    # SearXNG
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{settings.SEARXNG_URL}/healthz")
            checks["searxng"] = "ok" if r.status_code == 200 else f"http {r.status_code}"
    except Exception as e:
        checks["searxng"] = f"error: {e}"

    all_ok = all("ok" in v for v in checks.values())
    return {"status": "ready" if all_ok else "degraded", "checks": checks}
