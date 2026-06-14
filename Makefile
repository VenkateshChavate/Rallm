.PHONY: up down build logs pull-models clean dev

## Start all services
up:
	docker compose up -d

## Stop all services
down:
	docker compose down

## Build all images
build:
	docker compose build

## View logs
logs:
	docker compose logs -f

## Pull Ollama models (run after `make up`)
pull-models:
	@echo "Pulling Ollama models..."
	docker exec ai-chat-ollama ollama pull qwen2.5
	docker exec ai-chat-ollama ollama pull llama3.1
	docker exec ai-chat-ollama ollama pull nomic-embed-text
	@echo "✅ Models ready!"

## Clean everything (removes volumes!)
clean:
	docker compose down -v
	docker system prune -f

## Start in dev mode
dev:
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up

## Show running services
ps:
	docker compose ps

## Restart a service (e.g. make restart SERVICE=backend)
restart:
	docker compose restart $(SERVICE)

## Open backend shell
shell-backend:
	docker exec -it ai-chat-backend bash

## Open MongoDB shell
shell-mongo:
	docker exec -it ai-chat-mongodb mongosh ai_chat_db

## Tail backend logs only
logs-backend:
	docker compose logs -f backend

## Tail frontend logs only
logs-frontend:
	docker compose logs -f frontend
