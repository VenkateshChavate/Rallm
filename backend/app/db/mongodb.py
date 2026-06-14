from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)

client: AsyncIOMotorClient = None
database: AsyncIOMotorDatabase = None


async def connect_to_mongo():
    global client, database
    logger.info(f"Connecting to MongoDB at {settings.MONGODB_URL}")
    client = AsyncIOMotorClient(settings.MONGODB_URL)
    database = client[settings.MONGODB_DB_NAME]
    await create_indexes()
    logger.info("Connected to MongoDB")


async def close_mongo_connection():
    global client
    if client:
        client.close()
        logger.info("Disconnected from MongoDB")


async def get_database() -> AsyncIOMotorDatabase:
    return database


async def create_indexes():
    db = database
    await db.users.create_index("email", unique=True)
    await db.users.create_index("username", unique=True)
    await db.conversations.create_index("user_id")
    await db.conversations.create_index("created_at")
    await db.messages.create_index("conversation_id")
    await db.messages.create_index("created_at")
    logger.info("MongoDB indexes created")
