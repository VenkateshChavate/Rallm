from fastapi import APIRouter, HTTPException, Depends
from app.core.security import get_current_user
from app.db.mongodb import get_database

router = APIRouter(prefix="/admin", tags=["Admin"])


async def require_admin(current_user: dict = Depends(get_current_user)):
    if not current_user.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


@router.get("/stats")
async def get_stats(admin: dict = Depends(require_admin)):
    db = await get_database()
    user_count = await db.users.count_documents({})
    conv_count = await db.conversations.count_documents({})
    msg_count = await db.messages.count_documents({})
    return {"users": user_count, "conversations": conv_count, "messages": msg_count}


@router.get("/users")
async def list_users(admin: dict = Depends(require_admin)):
    db = await get_database()
    cursor = db.users.find({}, {"hashed_password": 0}).sort("created_at", -1).limit(100)
    users = await cursor.to_list(100)
    for u in users:
        u["id"] = str(u.pop("_id"))
    return users
