#!/bin/bash

# Monitor the health of the LGTM stack
echo "Monitoring LGTM stack health..."

# Navigate to project root
cd "$(dirname "$0")/.."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
  echo "Error: Docker is not running. Please start Docker and try again."
  exit 1
fi

# Define services and their health check endpoints
declare -A services=(
  ["Loki"]="http://localhost:3100/ready"
  ["Tempo"]="http://localhost:3200/ready"
  ["Mimir"]="http://localhost:9009/ready"
  ["Grafana"]="http://localhost:3000/api/health"
  ["Prometheus"]="http://localhost:9090/-/healthy"
)

# Function to check service health
check_service_health() {
  local service=$1
  local url=$2
  
  echo -n "Checking $service health... "
  
  if curl -s -f "$url" > /dev/null 2>&1; then
    echo -e "\e[32mOK\e[0m"
    return 0
  else
    echo -e "\e[31mFAILED\e[0m"
    return 1
  fi
}

# Check if services are running in Docker
check_docker_status() {
  local service=$1
  local container_name=$(docker-compose ps -q "$service" 2>/dev/null)
  
  if [ -z "$container_name" ]; then
    echo -e "\e[31mNot running\e[0m"
    return 1
  fi
  
  local status=$(docker inspect --format='{{.State.Status}}' "$container_name" 2>/dev/null)
  
  if [ "$status" == "running" ]; then
    echo -e "\e[32mRunning\e[0m"
    return 0
  else
    echo -e "\e[31m$status\e[0m"
    return 1
  fi
}

# Check Docker status for all services
echo "Docker container status:"
echo "------------------------"
for service in "loki" "tempo" "mimir" "grafana" "prometheus"; do
  echo -n "$service: "
  check_docker_status "$service"
done
echo ""

# Check health endpoints for all services
echo "Health check status:"
echo "-------------------"
for service in "${!services[@]}"; do
  check_service_health "$service" "${services[$service]}"
done
echo ""

# Check metrics server
echo "Metrics server status:"
echo "---------------------"
if pgrep -f "bun metrics-server.ts" > /dev/null; then
  echo -e "Metrics server: \e[32mRunning\e[0m"
else
  echo -e "Metrics server: \e[31mNot running\e[0m"
fi
echo ""

# Show resource usage
echo "Resource usage:"
echo "--------------"
docker stats --no-stream loki tempo mimir grafana prometheus

# Show logs summary
echo ""
echo "Recent logs summary (last 10 lines for each service):"
echo "----------------------------------------------------"
for service in "loki" "tempo" "mimir" "grafana" "prometheus"; do
  echo -e "\e[1m$service logs:\e[0m"
  docker-compose logs --tail=10 "$service" 2>/dev/null || echo "No logs available"
  echo ""
done

echo "LGTM stack monitoring complete!" 