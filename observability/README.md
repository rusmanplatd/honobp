# LGTM Stack Integration

This project includes integration with the LGTM (Loki, Grafana, Tempo, Mimir) observability stack.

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

1. Start the stack with Docker Compose:

```bash
docker-compose up -d
```

2. Access Grafana at http://localhost:3000 (default credentials: admin/admin)

3. The following datasources are pre-configured:
   - Mimir (Prometheus metrics)
   - Loki (Logs)
   - Tempo (Traces)

4. A basic dashboard is provided at `/var/lib/grafana/dashboards/honobp-dashboard.json`

## Integration Points

- **Logging**: All application logs are sent to Loki with appropriate labels
- **Metrics**: Application metrics are collected and sent to Mimir
- **Tracing**: Distributed tracing is implemented using OpenTelemetry and sent to Tempo
- **Correlation**: Logs include trace IDs for correlation with traces

## Development

When developing locally, you can use the following commands:

```bash
# Start the application with the LGTM stack
docker-compose up -d

# Run the metrics server separately
bun metrics-server.ts
``` 