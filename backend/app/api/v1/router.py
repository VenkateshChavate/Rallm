from fastapi import APIRouter
from app.api.v1.endpoints import auth, conversations, chat, admin, search, health

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(conversations.router)
api_router.include_router(chat.router)
api_router.include_router(admin.router)
api_router.include_router(search.router)
api_router.include_router(health.router)
