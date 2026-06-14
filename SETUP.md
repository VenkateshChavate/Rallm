# 🛠️ Setup & Installation Guide

Complete step-by-step guide to run the AI Chat Application locally and in production.

---

## 📋 Prerequisites

| Requirement | Version | Notes |
|-------------|---------|-------|
| Docker | 24.0+ | [Install Docker](https://docs.docker.com/get-docker/) |
| Docker Compose | 2.20+ | Included with Docker Desktop |
| RAM | 16 GB+ | 8 GB minimum (no GPU), 16 GB recommended |
| Disk | 20 GB+ | For LLM models |
| OS | Linux / macOS / Windows WSL2 | Windows: use WSL2 |

---

## ⚡ Quick Start (5 minutes)

```bash
# 1. Extract the ZIP
unzip ai-chat-app.zip
cd ai-chat-app

# 2. Start all services
docker compose up -d

# 3. Pull AI models (takes 5-15 min depending on internet speed)
make pull-models
# OR manually:
docker exec ai-chat-ollama ollama pull qwen2.5
docker exec ai-chat-ollama ollama pull llama3.1

# 4. Open your browser
open http://localhost
```

---

## 🔧 Detailed Setup

### Step 1 — Extract & Enter Directory

```bash
unzip ai-chat-app.zip
cd ai-chat-app
```

### Step 2 — Configure Environment

The `.env` files are pre-configured for local Docker use. For production, edit them:

**Backend config** (`backend/.env`):
```env
# IMPORTANT: Change this secret key!
SECRET_KEY=your-random-64-character-secret-key-here

# For MongoDB Atlas (optional, local MongoDB works by default):
# MONGODB_URL=mongodb+srv://user:password@cluster.mongodb.net/
```

**Frontend config** (`frontend/.env.local`):
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### Step 3 — Start Docker Services

```bash
# Start everything
docker compose up -d

# Check all services are running
docker compose ps
```

Expected output:
```
NAME                    STATUS
ai-chat-frontend        running
ai-chat-backend         running
ai-chat-mongodb         running
ai-chat-qdrant          running
ai-chat-ollama          running
ai-chat-searxng         running
ai-chat-nginx           running
```

### Step 4 — Pull AI Models

This is required before the chat works:

```bash
# Pull the main chat models
docker exec ai-chat-ollama ollama pull qwen2.5
docker exec ai-chat-ollama ollama pull llama3.1

# Pull the embedding model (for RAG/search)
docker exec ai-chat-ollama ollama pull nomic-embed-text
```

> ⏱️ **Note:** `qwen2.5` is ~4.7 GB and `llama3.1` is ~4.7 GB. This may take 5–20 minutes.

### Step 5 — Access the Application

| Service | URL | Description |
|---------|-----|-------------|
| **App** | http://localhost | Main chat interface |
| **API Docs** | http://localhost:8000/api/docs | Swagger UI |
| **Qdrant UI** | http://localhost:6333/dashboard | Vector DB dashboard |
| **SearXNG** | http://localhost:8080 | Search engine |

### Step 6 — Create Your Account

1. Go to http://localhost
2. Click **"Sign up"**
3. Enter username, email, password
4. Start chatting!

---

## 🏠 Local Development (Without Docker)

If you want to run services individually for development:

### Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate       # Linux/macOS
# venv\Scripts\activate        # Windows

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env — change MONGODB_URL, QDRANT_HOST, OLLAMA_BASE_URL to localhost

# Run dev server
uvicorn app.main:app --reload --port 8000
```

Backend will be at: http://localhost:8000/api/docs

### Frontend

```bash
cd frontend

# Install dependencies
npm install --legacy-peer-deps

# Configure environment
cp .env.example .env.local
# NEXT_PUBLIC_API_URL=http://localhost:8000

# Run dev server
npm run dev
```

Frontend will be at: http://localhost:3000

### External Services (Docker only)

```bash
# Start just the infrastructure services
docker compose up -d mongodb qdrant ollama searxng
```

---

## 🗂️ Project Structure

```
ai-chat-app/
│
├── 📁 frontend/                    # Next.js 14 App
│   ├── src/
│   │   ├── app/
│   │   │   ├── chat/               # Chat pages (new + conversation)
│   │   │   │   ├── page.tsx        # New chat / welcome screen
│   │   │   │   ├── layout.tsx      # Chat layout with sidebar
│   │   │   │   └── [id]/page.tsx   # Individual conversation
│   │   │   ├── login/page.tsx      # Login page
│   │   │   ├── register/page.tsx   # Registration page
│   │   │   ├── settings/page.tsx   # Settings (theme etc.)
│   │   │   ├── profile/page.tsx    # User profile
│   │   │   ├── layout.tsx          # Root layout
│   │   │   └── globals.css         # Global styles + CSS vars
│   │   ├── components/
│   │   │   ├── chat/
│   │   │   │   ├── ChatInput.tsx       # Message input box
│   │   │   │   ├── MessageBubble.tsx   # Chat message display
│   │   │   │   └── MarkdownRenderer.tsx # MD + syntax highlight
│   │   │   └── layout/
│   │   │       ├── Sidebar.tsx         # Conversation list sidebar
│   │   │       └── Providers.tsx       # Theme + Query providers
│   │   ├── store/
│   │   │   ├── authStore.ts        # Auth state (Zustand)
│   │   │   └── chatStore.ts        # Chat/conversation state
│   │   └── lib/
│   │       └── api.ts              # Axios client + SSE streaming
│   ├── package.json
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── Dockerfile
│
├── 📁 backend/                     # FastAPI App
│   ├── app/
│   │   ├── main.py                 # FastAPI app entry point
│   │   ├── api/v1/
│   │   │   ├── router.py           # API router aggregator
│   │   │   └── endpoints/
│   │   │       ├── auth.py         # Register/Login/Profile
│   │   │       ├── conversations.py # CRUD conversations
│   │   │       ├── chat.py         # Streaming chat + regenerate
│   │   │       └── admin.py        # Admin stats/users
│   │   ├── core/
│   │   │   ├── config.py           # Settings (pydantic-settings)
│   │   │   ├── security.py         # JWT, password hashing
│   │   │   ├── middleware.py       # Rate limiting, logging
│   │   │   └── logging.py          # Log config
│   │   ├── db/
│   │   │   └── mongodb.py          # Motor async MongoDB client
│   │   ├── schemas/
│   │   │   └── schemas.py          # All Pydantic models
│   │   └── services/
│   │       ├── llm_service.py      # Ollama streaming client
│   │       └── rag/
│   │           └── rag_service.py  # Full RAG pipeline
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
│
├── 📁 nginx/
│   └── nginx.conf                  # Reverse proxy + rate limits
│
├── 📁 docker/
│   ├── searxng/
│   │   ├── settings.yml            # SearXNG search config
│   │   └── limiter.toml            # Bot protection config
│   └── setup-ollama.sh             # Model download script
│
├── docker-compose.yml              # Production compose
├── docker-compose.dev.yml          # Dev override
├── Makefile                        # Convenient shortcuts
└── README.md
```

---

## 🔌 API Reference

### Authentication

```http
POST /api/v1/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "username": "myuser",
  "password": "securepass123",
  "full_name": "My Name"
}
```

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "user@example.com", "password": "securepass123" }
```

### Chat (Server-Sent Events)

```http
POST /api/v1/chat/stream
Authorization: Bearer <token>
Content-Type: application/json

{
  "message": "What is the latest news in AI?",
  "conversation_id": "optional-existing-id",
  "model": "qwen2.5",
  "use_rag": true
}
```

SSE event types returned:
- `conversation_id` — ID of the conversation
- `status` — Progress messages ("Searching web...", "Generating...")
- `sources` — Array of web sources used
- `token` — Streaming text chunk
- `done` — Stream complete

### Conversations

```http
GET  /api/v1/conversations          # List all
POST /api/v1/conversations          # Create new
GET  /api/v1/conversations/{id}     # Get one
PUT  /api/v1/conversations/{id}     # Rename/archive
DELETE /api/v1/conversations/{id}   # Delete

GET  /api/v1/conversations/{id}/messages  # Get messages
```

---

## 🐳 Docker Services Explained

| Container | Image | Purpose |
|-----------|-------|---------|
| `ai-chat-nginx` | nginx:alpine | Routes traffic to frontend/backend |
| `ai-chat-frontend` | Custom (Next.js) | React chat UI |
| `ai-chat-backend` | Custom (FastAPI) | API + RAG pipeline |
| `ai-chat-mongodb` | mongo:7.0 | Stores users, conversations, messages |
| `ai-chat-qdrant` | qdrant/qdrant | Vector embeddings for RAG |
| `ai-chat-ollama` | ollama/ollama | Runs LLM models locally |
| `ai-chat-searxng` | searxng/searxng | Privacy-friendly web search |

---

## 🚀 Production Deployment

### 1. Security Hardening

```bash
# Generate a strong secret key
python3 -c "import secrets; print(secrets.token_urlsafe(64))"
```

Edit `backend/.env`:
```env
SECRET_KEY=<generated-key-above>
DEBUG=false
ALLOWED_ORIGINS=["https://yourdomain.com"]
```

### 2. MongoDB Atlas (Recommended for Production)

1. Create free cluster at https://cloud.mongodb.com
2. Get connection string
3. Edit `backend/.env`:
```env
MONGODB_URL=mongodb+srv://user:password@cluster.mongodb.net/?retryWrites=true&w=majority
```

### 3. Enable HTTPS (SSL)

Place certificates in `nginx/certs/`:
```
nginx/certs/cert.pem
nginx/certs/key.pem
```

Add to `nginx/nginx.conf`:
```nginx
server {
    listen 443 ssl;
    ssl_certificate /etc/nginx/certs/cert.pem;
    ssl_certificate_key /etc/nginx/certs/key.pem;
    ...
}
```

### 4. Deploy

```bash
docker compose up -d --build
make pull-models
```

---

## ⚙️ Configuration Reference

### Backend Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `SECRET_KEY` | random | JWT signing key — **change in prod!** |
| `MONGODB_URL` | `mongodb://mongodb:27017` | MongoDB connection |
| `MONGODB_DB_NAME` | `ai_chat_db` | Database name |
| `OLLAMA_MODEL` | `qwen2.5` | Default LLM model |
| `OLLAMA_BASE_URL` | `http://ollama:11434` | Ollama API URL |
| `SEARXNG_URL` | `http://searxng:8080` | SearXNG URL |
| `QDRANT_HOST` | `qdrant` | Qdrant hostname |
| `EMBEDDING_MODEL` | `BAAI/bge-small-en-v1.5` | HuggingFace model |
| `CHUNK_SIZE` | `512` | RAG chunk size (tokens) |
| `TOP_K_RESULTS` | `5` | Results to retrieve |
| `RATE_LIMIT_REQUESTS` | `100` | Requests per window |
| `RATE_LIMIT_WINDOW` | `60` | Rate limit window (sec) |

---

## 🐛 Troubleshooting

### App not loading at http://localhost

```bash
# Check all containers are running
docker compose ps

# View nginx logs
docker compose logs nginx

# Rebuild if needed
docker compose down && docker compose up -d --build
```

### Chat returns error / no response

```bash
# Check if Ollama is running and models are pulled
docker exec ai-chat-ollama ollama list

# Pull missing model
docker exec ai-chat-ollama ollama pull qwen2.5

# Check backend logs
docker compose logs backend -f
```

### RAG / Web search not working

```bash
# Check SearXNG
curl http://localhost:8080/search?q=test&format=json

# Check Qdrant
curl http://localhost:6333/collections
```

### MongoDB connection issues

```bash
# Check MongoDB is running
docker compose logs mongodb

# Connect and verify
docker exec -it ai-chat-mongodb mongosh ai_chat_db --eval "db.users.countDocuments()"
```

### Out of memory during model loading

- Use a smaller model: `ollama pull qwen2.5:1.5b`
- Increase Docker memory in Docker Desktop settings (Preferences → Resources)
- Minimum 8 GB RAM for `qwen2.5` 7B model

### Port already in use

```bash
# Find what's using port 80
sudo lsof -i :80
# or
sudo netstat -tulpn | grep :80
```

Edit `docker-compose.yml` to use different ports (e.g., `"8888:80"`)

---

## 📦 Makefile Commands

```bash
make up           # Start all services
make down         # Stop all services
make build        # Rebuild images
make logs         # Follow all logs
make pull-models  # Download Ollama models
make clean        # Remove everything (including data!)
make ps           # Show service status
make shell-backend  # Shell into backend container
make shell-mongo    # MongoDB shell
make logs-backend   # Backend logs only
make logs-frontend  # Frontend logs only
```

---

## 🔄 Adding New LLM Models

```bash
# Browse available models: https://ollama.com/library

# Pull any model
docker exec ai-chat-ollama ollama pull mistral
docker exec ai-chat-ollama ollama pull codellama
docker exec ai-chat-ollama ollama pull phi3

# Models auto-appear in the UI's model selector
```

---

## 📊 Tech Stack Summary

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Zustand, React Query |
| Backend | FastAPI, Python 3.11, Motor (async MongoDB) |
| Auth | JWT (access + refresh tokens), bcrypt |
| Database | MongoDB (users, conversations, messages) |
| Vector DB | Qdrant (embeddings storage) |
| LLM | Ollama (Qwen2.5, Llama 3.1) |
| Embeddings | sentence-transformers (BGE) |
| Reranker | Cross-Encoder (MS-MARCO) |
| Web Search | SearXNG (self-hosted, privacy-friendly) |
| Scraping | Trafilatura + BeautifulSoup4 |
| Proxy | Nginx (rate limiting, SSE support) |
| Container | Docker + Docker Compose |
