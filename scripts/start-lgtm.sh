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

# Check if configuration files exist
if [ ! -f "observability/tempo.yaml" ] || [ ! -f "observability/mimir.yaml" ]; then
  echo "Error: Missing configuration files. Please make sure observability/tempo.yaml and observability/mimir.yaml exist."
  exit 1
fi

# Check if Prometheus config exists, create if not
if [ ! -f "observability/prometheus/prometheus.yml" ]; then
  echo "Creating Prometheus configuration..."
  mkdir -p observability/prometheus
  cat > observability/prometheus/prometheus.yml << EOF
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'prometheus'
    static_configs:
      - targets: ['localhost:9090']

  - job_name: 'honobp'
    static_configs:
      - targets: ['app:9091']
    metrics_path: '/metrics'

remote_write:
  - url: http://mimir:9009/api/v1/push
    name: mimir
    send_exemplars: true
EOF
fi

# Check if any LGTM services are already running
if docker-compose ps | grep -q "loki\|grafana\|tempo\|mimir\|prometheus"; then
  echo "Some LGTM services are already running. Stopping them first..."
  docker-compose stop loki grafana tempo mimir prometheus
fi

# Pull latest images
echo "Pulling latest images..."
docker-compose pull loki grafana tempo mimir prometheus

# Start the LGTM stack
echo "Starting LGTM services..."
docker-compose up -d loki grafana tempo mimir prometheus

# Wait for services to be ready
echo "Waiting for services to be ready..."
MAX_RETRIES=30
RETRY_INTERVAL=2

# Function to check if a service is ready
check_service() {
  local service=$1
  local url=$2
  local retries=0
  
  echo -n "Waiting for $service to be ready..."
  
  while [ $retries -lt $MAX_RETRIES ]; do
    if curl -s -f "$url" > /dev/null 2>&1; then
      echo " OK"
      return 0
    fi
    
    echo -n "."
    sleep $RETRY_INTERVAL
    retries=$((retries + 1))
  done
  
  echo " FAILED"
  return 1
}

# Check each service
check_service "Loki" "http://localhost:3100/ready" || echo "Warning: Loki may not be ready yet"
check_service "Tempo" "http://localhost:3200/ready" || echo "Warning: Tempo may not be ready yet"
check_service "Mimir" "http://localhost:9009/ready" || echo "Warning: Mimir may not be ready yet"
check_service "Grafana" "http://localhost:3000/api/health" || echo "Warning: Grafana may not be ready yet"
check_service "Prometheus" "http://localhost:9090/-/healthy" || echo "Warning: Prometheus may not be ready yet"

# Start the metrics server if not already running
if ! pgrep -f "bun metrics-server.ts" > /dev/null; then
  echo "Starting metrics server..."
  bun metrics-server.ts &
  echo "Metrics server started with PID $!"
else
  echo "Metrics server is already running"
fi

echo ""
echo "LGTM stack setup complete!"
echo "Services available at:"
echo "- Grafana: http://localhost:3000 (admin/admin)"
echo "- Loki: http://localhost:3100"
echo "- Tempo: http://localhost:3200"
echo "- Mimir: http://localhost:9009"
echo "- Prometheus: http://localhost:9090"
echo ""
echo "To view logs: docker-compose logs -f loki grafana tempo mimir prometheus"
echo "To stop the stack: docker-compose stop loki grafana tempo mimir prometheus" 