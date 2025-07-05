# k6 Load Testing Suite for HonoBP API

This comprehensive k6 test suite provides load testing capabilities for the HonoBP API with multiple test scenarios, comprehensive endpoint coverage, and detailed performance monitoring.

## 🚀 Quick Start

### Prerequisites

- [k6](https://k6.io/docs/get-started/installation/) installed
- HonoBP API server running
- Node.js (for test data generation utilities)

### Installation

1. Clone the repository and navigate to the k6-tests directory:
```bash
cd k6-tests
```

2. Copy the environment configuration:
```bash
cp .env.example .env
```

3. Update the `.env` file with your API configuration:
```bash
# Basic configuration
BASE_URL=http://localhost:3000
ADMIN_EMAIL=admin@yourdomain.com
ADMIN_PASSWORD=YourAdminPassword123!
USER_EMAIL=user@yourdomain.com
USER_PASSWORD=YourUserPassword123!
```

### Running Tests

#### Quick Smoke Test
```bash
k6 run --env TEST_TYPE=smoke main.js
```

#### Load Test
```bash
k6 run --env TEST_TYPE=load main.js
```

#### Stress Test
```bash
k6 run --env TEST_TYPE=stress main.js
```

#### All Scenarios
```bash
k6 run main.js
```

## 📊 Test Scenarios

### 1. Smoke Tests
- **Purpose**: Basic functionality verification
- **VUs**: 1
- **Duration**: 30 seconds
- **Use Case**: CI/CD pipeline validation

### 2. Load Tests
- **Purpose**: Normal expected load testing
- **VUs**: 10 (ramping up/down)
- **Duration**: 9 minutes
- **Use Case**: Performance baseline establishment

### 3. Stress Tests
- **Purpose**: High load testing to find breaking points
- **VUs**: 40 (ramping up/down)
- **Duration**: 16 minutes
- **Use Case**: Capacity planning

### 4. Spike Tests
- **Purpose**: Sudden traffic spike simulation
- **VUs**: 10 → 100 → 10
- **Duration**: 3 minutes
- **Use Case**: Auto-scaling validation

### 5. Volume Tests
- **Purpose**: Large data operations testing
- **VUs**: 5
- **Duration**: 10 minutes
- **Use Case**: Data processing validation

### 6. Soak Tests
- **Purpose**: Extended duration testing
- **VUs**: 10
- **Duration**: 30 minutes
- **Use Case**: Memory leak detection

### 7. Authentication Focused Tests
- **Purpose**: Auth system stress testing
- **VUs**: 5
- **Duration**: 5 minutes
- **Use Case**: Security validation

### 8. API Coverage Tests
- **Purpose**: Complete endpoint testing
- **VUs**: 1
- **Iterations**: 1
- **Use Case**: Functional validation

## 🎯 Tested Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Token refresh
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Current user info
- `GET /api/auth/sessions` - Active sessions
- `DELETE /api/auth/sessions/:id` - Terminate session

### User Management
- `GET /api/users` - List users
- `GET /api/users/:id` - Get user by ID
- `POST /api/users` - Create user
- `PUT /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user
- `GET /api/users/search` - Search users

### Health Checks
- `GET /health` - Basic health check
- `GET /api/health` - Detailed health check
- `GET /api/health/liveness` - Liveness probe
- `GET /api/health/readiness` - Readiness probe

### Tenant Management
- `GET /api/tenants` - List tenants
- `POST /api/tenants` - Create tenant
- `GET /api/tenants/:id` - Get tenant
- `PUT /api/tenants/:id` - Update tenant
- `DELETE /api/tenants/:id` - Delete tenant

### Project Management
- `GET /api/projects` - List projects
- `POST /api/projects` - Create project
- `GET /api/projects/:id` - Get project
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Service Management
- `GET /api/services` - List services
- `POST /api/services` - Create service
- `GET /api/services/:id` - Get service
- `PUT /api/services/:id` - Update service
- `DELETE /api/services/:id` - Delete service

### Notifications
- `GET /api/notifications` - List notifications
- `POST /api/notifications` - Create notification
- `GET /api/notifications/:id` - Get notification
- `PUT /api/notifications/:id/read` - Mark as read
- `DELETE /api/notifications/:id` - Delete notification

### File Management
- `POST /api/files/upload` - Upload file
- `GET /api/files` - List files
- `GET /api/files/:id` - Get file
- `DELETE /api/files/:id` - Delete file
- `GET /api/files/info` - Storage info

### Cache Management
- `GET /api/cache/keys` - List cache keys
- `GET /api/cache/stats` - Cache statistics
- `POST /api/cache/set` - Set cache value
- `GET /api/cache/get/:key` - Get cache value
- `DELETE /api/cache/clear` - Clear cache

### Observability
- `GET /api/observability/metrics` - Prometheus metrics
- `GET /api/observability/health` - Health status
- `GET /api/observability/traces` - Trace data

### Job Management
- `GET /api/jobs` - List job queues
- `POST /api/jobs` - Create job
- `GET /api/jobs/:queue` - Get queue details
- `GET /api/jobs/:queue/:id` - Get job details

### MFA (Multi-Factor Authentication)
- `GET /api/mfa/status` - MFA status
- `POST /api/mfa/totp/init` - Initialize TOTP
- `POST /api/mfa/totp/verify` - Verify TOTP
- `POST /api/mfa/sms/send` - Send SMS code
- `POST /api/mfa/sms/verify` - Verify SMS code

### WebAuthn
- `GET /api/webauthn/register/options` - Registration options
- `POST /api/webauthn/register/verify` - Verify registration
- `GET /api/webauthn/authenticate/options` - Authentication options
- `POST /api/webauthn/authenticate/verify` - Verify authentication

### SSO (Single Sign-On)
- `GET /api/sso/providers` - List SSO providers
- `POST /api/sso/providers` - Create SSO provider
- `GET /api/sso/providers/:id` - Get SSO provider
- `PUT /api/sso/providers/:id` - Update SSO provider

### System Metrics
- `GET /api/system-metrics` - System metrics
- `GET /api/system-metrics/database` - Database metrics
- `GET /api/system-metrics/cache` - Cache metrics
- `GET /api/system-metrics/websocket` - WebSocket metrics

## 📈 Performance Thresholds

### Default Thresholds
- **Response Time (P95)**: < 2000ms
- **Response Time (P99)**: < 5000ms
- **Error Rate**: < 10%
- **Availability**: > 99%

### Scenario-Specific Thresholds
- **Smoke Tests**: P95 < 1000ms, Error Rate < 1%
- **Load Tests**: P95 < 2000ms, Error Rate < 5%
- **Stress Tests**: P95 < 3000ms, Error Rate < 20%
- **Spike Tests**: P95 < 5000ms, Error Rate < 30%

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `BASE_URL` | API base URL | `http://localhost:3000` |
| `TEST_ENV` | Test environment | `development` |
| `ADMIN_EMAIL` | Admin user email | `admin@test.com` |
| `ADMIN_PASSWORD` | Admin user password | `AdminPass123!` |
| `USER_EMAIL` | Regular user email | `user@test.com` |
| `USER_PASSWORD` | Regular user password | `UserPass123!` |
| `CLEANUP_TEST_DATA` | Clean up test data after tests | `true` |
| `VERBOSE` | Enable verbose logging | `false` |

### Test Scenarios Configuration

| Scenario | VUs | Duration | Environment Variable |
|----------|-----|----------|---------------------|
| Smoke | 1 | 30s | `SMOKE_VUS`, `SMOKE_DURATION` |
| Load | 10 | 5m | `LOAD_VUS`, `LOAD_DURATION` |
| Stress | 40 | 10m | `STRESS_VUS`, `STRESS_DURATION` |
| Spike | 100 | 2m | `SPIKE_VUS`, `SPIKE_DURATION` |
| Volume | 5 | 10m | `VOLUME_VUS`, `VOLUME_DURATION` |
| Soak | 10 | 30m | `SOAK_VUS`, `SOAK_DURATION` |

## 📊 Monitoring & Reporting

### Built-in Reports
- **HTML Report**: `summary.html`
- **JSON Report**: `summary.json`
- **Text Summary**: `summary.txt`

### Custom Metrics
- `auth_errors`: Authentication error rate
- `auth_success`: Successful authentication count
- `user_operations`: User operation count
- `health_response_time`: Health check response time

### Integration Options
- **Prometheus**: Export metrics to Prometheus
- **InfluxDB**: Store time-series data
- **Grafana**: Visualize performance dashboards
- **Slack**: Send notifications

## 🧪 Test Data Management

### Automatic Test Data Generation
- Users with realistic profiles
- Tenants with proper configuration
- Projects with metadata
- Services with health checks
- Notifications with various types
- Files with different formats

### Test Data Cleanup
- Automatic cleanup after tests (configurable)
- Tenant isolation
- User session management
- File cleanup

## 🔍 Advanced Usage

### Running Specific Test Modules
```bash
# Run only authentication tests
k6 run --env TEST_TYPE=auth_focused main.js

# Run API coverage tests
k6 run --env TEST_TYPE=api_coverage main.js
```

### Custom Configuration
```bash
# Override specific settings
k6 run --env BASE_URL=https://staging.api.com --env LOAD_VUS=20 main.js

# Enable verbose logging
k6 run --env VERBOSE=true --env LOG_REQUESTS=true main.js
```

### CI/CD Integration
```yaml
# Example GitHub Actions workflow
name: Load Tests
on: [push, pull_request]
jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Run k6 load tests
        run: |
          k6 run --env TEST_TYPE=smoke k6-tests/main.js
```

## 🛠️ Development

### File Structure
```
k6-tests/
├── main.js                 # Main test runner
├── utils/
│   ├── config.js          # Configuration management
│   ├── auth-helper.js     # Authentication utilities
│   └── test-data.js       # Test data generation
├── tests/
│   ├── auth.js            # Authentication tests
│   ├── user.js            # User management tests
│   ├── health.js          # Health check tests
│   ├── tenant.js          # Tenant management tests
│   ├── project.js         # Project management tests
│   ├── service.js         # Service management tests
│   ├── notification.js    # Notification tests
│   ├── file.js            # File management tests
│   ├── cache.js           # Cache management tests
│   ├── observability.js   # Observability tests
│   ├── web-push.js        # Web Push tests
│   ├── job.js             # Job management tests
│   ├── mfa.js             # MFA tests
│   ├── webauthn.js        # WebAuthn tests
│   ├── sso.js             # SSO tests
│   ├── metrics.js         # Metrics tests
│   └── system-metrics.js  # System metrics tests
├── .env.example           # Environment configuration template
└── README.md              # This file
```

### Adding New Tests
1. Create a new test module in `tests/`
2. Import and initialize in `main.js`
3. Add configuration options to `utils/config.js`
4. Update test scenarios as needed

### Custom Metrics
```javascript
import { Rate, Counter, Trend } from 'k6/metrics';

const customErrors = new Rate('custom_errors');
const customSuccess = new Counter('custom_success');
const customDuration = new Trend('custom_duration');
```

## 🐛 Troubleshooting

### Common Issues

1. **Connection Refused**
   - Ensure API server is running
   - Check `BASE_URL` configuration
   - Verify network connectivity

2. **Authentication Failures**
   - Verify admin/user credentials
   - Check tenant configuration
   - Ensure multi-tenancy settings match

3. **High Error Rates**
   - Check API server logs
   - Verify database connectivity
   - Review rate limiting settings

4. **Performance Issues**
   - Monitor system resources
   - Check database performance
   - Review cache configuration

### Debug Mode
```bash
# Enable verbose logging
k6 run --env VERBOSE=true --env LOG_REQUESTS=true main.js

# Log responses for debugging
k6 run --env LOG_RESPONSES=true main.js
```

## 📚 Resources

- [k6 Documentation](https://k6.io/docs/)
- [k6 Best Practices](https://k6.io/docs/misc/best-practices/)
- [Performance Testing Guide](https://k6.io/docs/testing-guides/)
- [k6 Extensions](https://k6.io/docs/extensions/)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Update documentation
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 📞 Support

For issues and questions:
- Create an issue in the repository
- Check the troubleshooting section
- Review k6 documentation
- Contact the development team 