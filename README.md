# 🤖 AI Chat Application

A production-ready AI chat application with RAG (Retrieval Augmented Generation) pipeline — similar to Perplexity AI. Built with Next.js, FastAPI, Ollama, Qdrant, and SearXNG.

## ✨ Features

- **Claude-inspired chat UI** with streaming responses
- **RAG Pipeline**: Web search → Scraping → Chunking → Embeddings → Reranking → LLM
- **Markdown rendering** with syntax highlighting
- **Authentication**: JWT with access + refresh tokens
- **Conversation management**: Create, rename, delete, archive, search
- **Dark/Light mode**
- **Model selection**: Qwen2.5, Llama 3.1
- **Mobile responsive**

## 🏗️ Architecture

```
User → Next.js Frontend → FastAPI Backend
                               ↓
                    ┌─────────────────────┐
                    │   RAG Pipeline      │
                    │                     │
                    │  SearXNG Search     │
                    │       ↓             │
                    │  Web Scraping       │
                    │  (Trafilatura+BS4)  │
                    │       ↓             │
                    │  Text Chunking      │
                    │       ↓             │
                    │  BGE Embeddings     │
                    │       ↓             │
                    │  Qdrant VectorDB    │
                    │       ↓             │
                    │  Cross-Encoder      │
                    │  Reranker           │
                    │       ↓             │
                    │  Ollama LLM         │
                    │  (Qwen2.5/Llama3.1) │
                    └─────────────────────┘
                               ↓
                    MongoDB (chat history)
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- 16GB+ RAM (for LLMs)
- 20GB+ disk space

### 1. Clone & Configure

```bash
git clone <repo-url>
cd ai-chat-app

# Backend config
cp backend/.env.example backend/.env
# Edit backend/.env — set SECRET_KEY, MONGODB_URL, etc.

# Frontend config
cp frontend/.env.example frontend/.env.local
```

### 2. Start Services

```bash
docker compose up -d
```

### 3. Pull Ollama Models

```bash
# Wait for Ollama to start, then:
chmod +x docker/setup-ollama.sh
./docker/setup-ollama.sh

# Or manually:
docker exec ai-chat-ollama ollama pull qwen2.5
docker exec ai-chat-ollama ollama pull llama3.1
docker exec ai-chat-ollama ollama pull nomic-embed-text
```

### 4. Open the App

Visit [http://localhost](http://localhost) → Register → Start chatting!

## 📁 Project Structure

```
ai-chat-app/
├── frontend/                    # Next.js App
│   ├── src/
│   │   ├── app/                 # App Router pages
│   │   │   ├── chat/            # Chat pages
│   │   │   ├── login/           # Auth pages
│   │   │   ├── register/
│   │   │   ├── settings/
│   │   │   └── profile/
│   │   ├── components/
│   │   │   ├── chat/            # Chat UI components
│   │   │   └── layout/          # Layout components
│   │   ├── store/               # Zustand state
│   │   └── lib/                 # API client
│   ├── Dockerfile
│   └── package.json
│
├── backend/                     # FastAPI App
│   ├── app/
│   │   ├── api/v1/endpoints/    # REST endpoints
│   │   ├── core/                # Config, security, middleware
│   │   ├── db/                  # MongoDB connection
│   │   ├── schemas/             # Pydantic models
│   │   └── services/
│   │       ├── rag/             # RAG pipeline
│   │       └── llm_service.py   # Ollama integration
│   ├── Dockerfile
│   └── requirements.txt
│
├── docker/
│   ├── searxng/settings.yml     # SearXNG config
│   └── setup-ollama.sh          # Model download script
│
├── nginx/nginx.conf             # Reverse proxy
└── docker-compose.yml
```

## 🔌 API Documentation

After starting, visit: http://localhost:8000/api/docs

### Key Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/auth/register` | Register |
| POST | `/api/v1/auth/login` | Login |
| GET | `/api/v1/auth/me` | Current user |
| GET | `/api/v1/conversations` | List conversations |
| POST | `/api/v1/conversations` | Create conversation |
| DELETE | `/api/v1/conversations/{id}` | Delete |
| GET | `/api/v1/conversations/{id}/messages` | Get messages |
| POST | `/api/v1/chat/stream` | **Stream chat** (SSE) |
| POST | `/api/v1/chat/regenerate/{id}` | Regenerate last response |
| GET | `/api/v1/chat/models` | Available Ollama models |

## ⚙️ Configuration

### MongoDB Atlas (Production)

Edit `backend/.env`:
```env
MONGODB_URL=mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority
```

### GPU Support (Ollama)

Uncomment GPU section in `docker-compose.yml`:
```yaml
ollama:
  deploy:
    resources:
      reservations:
        devices:
          - driver: nvidia
            count: all
            capabilities: [gpu]
```

### Adding Models

```bash
docker exec ai-chat-ollama ollama pull mistral
docker exec ai-chat-ollama ollama pull codellama
```

## 🔧 Development

### Backend (local)
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Frontend (local)
```bash
cd frontend
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

## 🚢 Production Deployment

1. Set strong `SECRET_KEY` in `backend/.env`
2. Use MongoDB Atlas instead of local MongoDB
3. Enable SSL in nginx (add certificates to `nginx/certs/`)
4. Set `ALLOWED_ORIGINS` to your domain
5. Configure firewall to only expose port 80/443

## 📊 Services & Ports

| Service | Port | Description |
|---------|------|-------------|
| Nginx | 80, 443 | Reverse proxy |
| Frontend | 3000 | Next.js (internal) |
| Backend | 8000 | FastAPI (internal) |
| MongoDB | 27017 | Database |
| Qdrant | 6333 | Vector DB |
| Ollama | 11434 | LLM server |
| SearXNG | 8080 | Search engine |

## 🐛 Troubleshooting

**Ollama not responding**: `docker logs ai-chat-ollama`

**Models not found**: Run `./docker/setup-ollama.sh`

**MongoDB connection failed**: Check `MONGODB_URL` in `.env`

**Frontend can't reach backend**: Verify `NEXT_PUBLIC_API_URL` is set correctly
