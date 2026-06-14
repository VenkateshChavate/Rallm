from fastapi import APIRouter, HTTPException, Depends, Query
from app.core.security import get_current_user
from app.services.rag.rag_service import rag_service

router = APIRouter(prefix="/search", tags=["Search"])


@router.get("")
async def search(
    q: str = Query(..., min_length=2),
    num_results: int = Query(5, ge=1, le=20),
    current_user: dict = Depends(get_current_user)
):
    """Run a raw web search via SearXNG."""
    await rag_service.initialize()
    results = await rag_service.search_web(q, num_results=num_results)
    return {
        "query": q,
        "results": [
            {
                "title": r.get("title", ""),
                "url": r.get("url", ""),
                "snippet": r.get("content", r.get("snippet", "")),
                "engine": r.get("engine", ""),
            }
            for r in results
        ]
    }


@router.post("/scrape")
async def scrape(url: str, current_user: dict = Depends(get_current_user)):
    """Scrape and clean content from a URL."""
    await rag_service.initialize()
    result = await rag_service.scrape_url(url)
    if not result:
        raise HTTPException(status_code=422, detail="Could not extract content from URL")
    return result
