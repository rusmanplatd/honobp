# LGTM Stack Integration

This project includes integration with the LGTM (Loki, Grafana, Tempo, Mimir) observability stack.

## Architecture

The following diagram shows the architecture of the LGTM stack integration:

```mermaid
flowchart TB
    subgraph "Application"
        App[HonoBP Application]
        MetricsServer[Metrics Server]
    end

    subgraph "LGTM Stack"
        subgraph "Data Collection"
            Loki[Loki]
            Tempo[Tempo]
            Mimir[Mimir]
            Prometheus[Prometheus]
        end
        
        subgraph "Visualization"
            Grafana[Grafana]
        end
    end
    
    subgraph "Data Storage"
        PostgreSQL[(PostgreSQL)]
        Redis[(Redis)]
    end
    
    App -->|Logs| Loki
    App -->|Traces| Tempo
    MetricsServer -->|Metrics| Mimir
    Prometheus -->|Scrapes| MetricsServer
    Prometheus -->|Remote Write| Mimir
    
    Grafana -->|Queries| Loki
    Grafana -->|Queries| Tempo
    Grafana -->|Queries| Mimir
    Grafana -->|Queries| Prometheus
    
    App -->|Data| PostgreSQL
    App -->|Cache| Redis
```

## Components

### Loki

[Loki](https://grafana.com/oss/loki/) is used for log aggregation. It provides:

- Centralized log storage
- Log querying with LogQL
- Label-based indexing for efficient searches
- Integration with Grafana for visualization

### Grafana

[Grafana](https://grafana.com/oss/grafana/) is used for visualization. It provides:

- Dashboards for metrics, logs, and traces
- Alerting
- Unified interface for all observability data

### Tempo

[Tempo](https://grafana.com/oss/tempo/) is used for distributed tracing. It provides:

- Storage and querying of trace data
- Integration with OpenTelemetry
- Correlation with logs and metrics
- Service graphs and span metrics

### Mimir

[Mimir](https://grafana.com/oss/mimir/) is used for metrics storage. It provides:

- Long-term storage for Prometheus metrics
- High availability
- Multi-tenancy
- Horizontal scalability

### Prometheus

[Prometheus](https://prometheus.io/) is used for metrics collection. It provides:

- Metrics scraping from various targets
- PromQL query language
- Alerting rules
- Remote write to Mimir for long-term storage

## Configuration

The LGTM stack is configured through environment variables:

### Logging (Loki)

```
LOKI_URL=http://loki:3100/loki/api/v1/push
LOG_LEVEL=info
```

### Metrics (Mimir)

```
METRICS_ENABLED=true
METRICS_EXPORTER=mimir
METRICS_ENDPOINT=http://mimir:9009/api/v1/push
```

### Tracing (Tempo)

```
TRACING_ENABLED=true
TRACING_EXPORTER=otlp
TRACING_ENDPOINT=http://tempo:4318/v1/traces
TRACING_SERVICE_NAME=honobp
TRACING_SERVICE_VERSION=1.0.0
```

## Usage

### Starting the Stack

You can start the LGTM stack using the provided script:

```bash
# Start the LGTM stack
bun run lgtm
```

Or manually with Docker Compose:

```bash
docker-compose up -d loki grafana tempo mimir prometheus
```

### Accessing the Services

- **Grafana**: http://localhost:3000 (default credentials: admin/admin)
- **Loki**: http://localhost:3100
- **Tempo**: http://localhost:3200
- **Mimir**: http://localhost:9009
- **Prometheus**: http://localhost:9090

### Development Environment

For development, use the development Docker Compose file:

```bash
docker-compose -f docker-compose.dev.yml up -d
```

This will start the LGTM stack with Grafana on port 3001 to avoid conflicts with the application.

## Integration Points

### Logging

All application logs are sent to Loki with appropriate labels:

- `level`: Log level (DEBUG, INFO, WARN, ERROR, FATAL)
- `app`: Application name
- `env`: Environment (development, production, test)
- `job`: Job name
- `traceID`: Trace ID for correlation with traces

Example log query in Grafana:

```
{job="honobp"} | json | level="ERROR"
```

### Metrics

Application metrics are collected and sent to Mimir. Key metrics include:

- `http_requests_total`: Counter for HTTP requests
- `http_request_duration_ms`: Histogram for HTTP request duration
- `active_connections`: Gauge for active connections
- `redis_operation_duration_ms`: Histogram for Redis operation duration
- `authentication_total`: Counter for authentication attempts
- `error_total`: Counter for errors

Example metrics query in Grafana:

```
sum(rate(http_requests_total[5m])) by (method, path)
```

### Tracing

Distributed tracing is implemented using OpenTelemetry and sent to Tempo. Features include:

- Automatic instrumentation for HTTP and Redis
- Custom span creation for business operations
- Error tracking in spans
- Context propagation between services
- Trace ID correlation with logs

## Troubleshooting

### Common Issues

1. **Services not starting**:
   - Check Docker logs: `docker-compose logs loki grafana tempo mimir prometheus`
   - Ensure ports are not already in use

2. **Metrics not appearing**:
   - Check if the metrics server is running: `ps aux | grep metrics-server`
   - Verify Prometheus targets: http://localhost:9090/targets

3. **Logs not appearing in Loki**:
   - Check Loki status: `curl http://localhost:3100/ready`
   - Verify log shipping configuration in the application

4. **Traces not appearing in Tempo**:
   - Check Tempo status: `curl http://localhost:3200/ready`
   - Verify OpenTelemetry configuration in the application

### Health Checks

All services have health check endpoints:

- Loki: http://localhost:3100/ready
- Tempo: http://localhost:3200/ready
- Mimir: http://localhost:9009/ready
- Grafana: http://localhost:3000/api/health
- Prometheus: http://localhost:9090/-/healthy 