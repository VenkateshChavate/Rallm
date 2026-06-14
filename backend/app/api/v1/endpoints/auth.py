from fastapi import APIRouter, HTTPException, status, Depends
from datetime import datetime
from bson import ObjectId

from app.schemas.schemas import UserCreate, UserLogin, TokenResponse, UserResponse, UserUpdate, UserPasswordChange
from app.core.security import (
    get_password_hash, verify_password, create_access_token,
    create_refresh_token, decode_token, get_current_user
)
from app.db.mongodb import get_database

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate):
    db = await get_database()

    existing = await db.users.find_one({"$or": [{"email": user_data.email}, {"username": user_data.username}]})
    if existing:
        raise HTTPException(status_code=400, detail="Email or username already registered")

    now = datetime.utcnow()
    user_doc = {
        "email": user_data.email,
        "username": user_data.username,
        "full_name": user_data.full_name,
        "hashed_password": get_password_hash(user_data.password),
        "avatar_url": None,
        "bio": None,
        "is_active": True,
        "is_admin": False,
        "created_at": now,
        "updated_at": now,
    }

    result = await db.users.insert_one(user_doc)
    user_id = str(result.inserted_id)

    access_token = create_access_token({"sub": user_id})
    refresh_token = create_refresh_token({"sub": user_id})

    user_response = UserResponse(
        id=user_id,
        email=user_data.email,
        username=user_data.username,
        full_name=user_data.full_name,
        is_active=True,
        created_at=now,
    )

    return TokenResponse(access_token=access_token, refresh_token=refresh_token, user=user_response)


@router.post("/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    db = await get_database()
    user = await db.users.find_one({"email": credentials.email})

    if not user or not verify_password(credentials.password, user["hashed_password"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    if not user.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account deactivated")

    user_id = str(user["_id"])
    access_token = create_access_token({"sub": user_id})
    refresh_token = create_refresh_token({"sub": user_id})

    user_response = UserResponse(
        id=user_id,
        email=user["email"],
        username=user["username"],
        full_name=user.get("full_name"),
        avatar_url=user.get("avatar_url"),
        is_active=user.get("is_active", True),
        created_at=user["created_at"],
    )

    return TokenResponse(access_token=access_token, refresh_token=refresh_token, user=user_response)


@router.post("/refresh")
async def refresh_token(token: str):
    payload = decode_token(token)
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=400, detail="Invalid refresh token")

    user_id = payload.get("sub")
    access_token = create_access_token({"sub": user_id})
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=str(current_user["_id"]),
        email=current_user["email"],
        username=current_user["username"],
        full_name=current_user.get("full_name"),
        avatar_url=current_user.get("avatar_url"),
        bio=current_user.get("bio"),
        is_active=current_user.get("is_active", True),
        created_at=current_user["created_at"],
    )


@router.put("/me", response_model=UserResponse)
async def update_profile(update_data: UserUpdate, current_user: dict = Depends(get_current_user)):
    db = await get_database()
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    update_dict["updated_at"] = datetime.utcnow()

    await db.users.update_one({"_id": current_user["_id"]}, {"$set": update_dict})
    updated = await db.users.find_one({"_id": current_user["_id"]})

    return UserResponse(
        id=str(updated["_id"]),
        email=updated["email"],
        username=updated["username"],
        full_name=updated.get("full_name"),
        avatar_url=updated.get("avatar_url"),
        bio=updated.get("bio"),
        is_active=updated.get("is_active", True),
        created_at=updated["created_at"],
    )


@router.post("/change-password")
async def change_password(data: UserPasswordChange, current_user: dict = Depends(get_current_user)):
    if not verify_password(data.old_password, current_user["hashed_password"]):
        raise HTTPException(status_code=400, detail="Incorrect current password")

    db = await get_database()
    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"hashed_password": get_password_hash(data.new_password), "updated_at": datetime.utcnow()}}
    )
    return {"message": "Password updated successfully"}
