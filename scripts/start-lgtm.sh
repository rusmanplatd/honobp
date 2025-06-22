#!/bin/bash

# Start the LGTM stack with Docker Compose
echo "Starting LGTM stack (Loki, Grafana, Tempo, Mimir)..."

# Navigate to project root
cd "$(dirname "$0")/.."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
  echo "Error: Docker is not running. Please start Docker and try again."
  exit 1
fi

# Start the LGTM stack
docker-compose up -d loki grafana tempo mimir

# Wait for services to be ready
echo "Waiting for services to be ready..."
sleep 5

# Check if services are running
if docker-compose ps | grep -q "loki\|grafana\|tempo\|mimir"; then
  echo "LGTM stack is running!"
  echo "- Grafana: http://localhost:3000 (admin/admin)"
  echo "- Loki: http://localhost:3100"
  echo "- Tempo: http://localhost:3200"
  echo "- Mimir: http://localhost:9009"
else
  echo "Error: Failed to start LGTM stack. Check Docker logs for details."
  exit 1
fi

# Start the metrics server
echo "Starting metrics server..."
bun metrics-server.ts &

echo "LGTM stack setup complete!" 