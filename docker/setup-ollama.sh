#!/bin/bash
# Setup Ollama models
echo "Pulling Ollama models..."

OLLAMA_URL=${OLLAMA_BASE_URL:-http://localhost:11434}

# Wait for Ollama
until curl -s "$OLLAMA_URL/api/tags" > /dev/null; do
  echo "Waiting for Ollama..."
  sleep 3
done

echo "Pulling qwen2.5..."
curl -s "$OLLAMA_URL/api/pull" -d '{"name":"qwen2.5"}'

echo "Pulling llama3.1..."
curl -s "$OLLAMA_URL/api/pull" -d '{"name":"llama3.1"}'

echo "Pulling nomic-embed-text (for embeddings)..."
curl -s "$OLLAMA_URL/api/pull" -d '{"name":"nomic-embed-text"}'

echo "Models ready!"
