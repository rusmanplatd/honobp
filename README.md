# Hono BP

A modern, secure REST API boilerplate built with Bun and Hono, featuring multi-tenancy, SSO support, MFA, WebAuthn, and real-time notifications.

## Features

- **Bun**: Ultra-fast JavaScript runtime and package manager
- **Hono**: Lightweight, high-performance web framework
- **PostgreSQL**: Powerful, open-source relational database with Drizzle ORM
- **WebSockets**: Real-time notifications and events
- **JWT Authentication**: Secure token-based authentication
- **Role-based Access Control**: Granular permission management
- **Multi-tenancy**: Support for multiple isolated tenants
- **SSO Integration**: Single Sign-On with external providers
- **Redis Caching**: Efficient permission and data caching
- **Multi-Factor Authentication**: TOTP, SMS, Email, and backup codes
- **WebAuthn**: Passwordless authentication with security keys
- **Observability**: Comprehensive monitoring with metrics, tracing, and health checks
- **OpenAPI**: API documentation with Swagger UI and zod-openapi validation
- **Rate Limiting**: Protection against abuse with configurable rate limits
- **Enhanced Security**: Comprehensive security headers and protections

## Features

### Authentication
- Local authentication with username/password
- OAuth 2.0 and OpenID Connect (OIDC) integration
  - Authorization Code Flow with PKCE
  - Implicit Flow for browser-based applications
  - Device Flow for IoT and CLI applications
  - Support for token refresh and revocation
- Email verification
- Multi-factor authentication (MFA)
  - Time-based one-time passwords (TOTP)
  - SMS verification codes
  - WebAuthn/FIDO2 support
- Risk-based authentication
- Password security policies
- Login attempt tracking

## Multi-tenancy

This API supports multi-tenancy through domain-based tenant identification. Each tenant has isolated:

- Users
- Roles
- Permissions
- SSO providers

### Tenant Identification

Tenants are identified by their domain. The system supports:

- Custom domains for each tenant
- Subdomain-based tenant identification
- Default tenant for the main domain

### Tenant Data Isolation

All data is isolated by tenant. The system ensures that:

- Users can only access data from their own tenant
- Permissions are scoped to tenants
- API endpoints respect tenant boundaries

## SSO Integration

The API supports Single Sign-On (SSO) with external identity providers:

- OAuth 2.0 / OpenID Connect support
- External user provisioning
- Mapping external users to internal roles
- Custom attribute mapping

### OAuth 2.0 and OpenID Connect

The API implements a comprehensive OAuth 2.0 and OpenID Connect (OIDC) solution:

- **Standard OAuth 2.0**: Support for the authorization code flow
- **OpenID Connect**: Extended OAuth 2.0 with identity layer
- **PKCE Support**: Enhanced security with Proof Key for Code Exchange
- **Auto-Discovery**: Automatic endpoint discovery for OIDC providers via `.well-known/openid-configuration`
- **Multiple Identity Providers**: Support for various identity providers
- **JWT Validation**: Validation of ID tokens from OIDC providers
- **User Account Linking**: Link existing accounts with external identity providers
- **OIDC Logout**: Support for RP-initiated logout

For detailed documentation, see [OAuth2 and OIDC Documentation](docs/oauth2-oidc.md).

### OAuth 2.0 Flow

The API implements a complete OAuth 2.0 flow:

1. **Initialization**: Generate authorization URL with state parameter for CSRF protection
2. **Authorization**: Redirect user to provider's authorization endpoint
3. **Callback**: Handle provider's response, exchange code for token
4. **User Info**: Fetch user profile from provider
5. **Authentication**: Create or update user, generate JWT token
6. **Completion**: Redirect user to specified URL with token

### Supported SSO Providers

- Generic OAuth 2.0 / OIDC providers
- Google
- GitHub
- Microsoft / Azure AD
- Okta
- Auth0
- AWS Cognito
- Keycloak
- Facebook
- Apple
- Custom provider configuration

## Multi-Factor Authentication (MFA)

Enhance security with Multi-Factor Authentication:

- Time-based One-Time Password (TOTP) support
- SMS-based verification codes
- Email-based verification codes
- Integration with authenticator apps (Google Authenticator, Authy, etc.)
- Backup codes for account recovery
- QR code generation for easy setup
- Multiple MFA devices per user
- Risk-based MFA challenges

## WebAuthn

Support for passwordless authentication using WebAuthn:

- Security key registration and management
- Cross-platform authenticator support
- Platform authenticator support (Windows Hello, Touch ID, etc.)
- User verification and presence requirements
- Credential management API

## Real-time Notifications

WebSocket-based real-time notification system:

- User-specific notifications
- Tenant-wide broadcasts
- Permission-based notifications
- Connection management with automatic cleanup
- Reconnection support
- Token refresh mechanism
- Secure authentication

## Multi-tenant User Support

Users can now belong to multiple tenants simultaneously:

- Each user can be associated with multiple tenants
- One tenant is designated as the "primary" tenant for each user
- When authenticating, users can specify which tenant they want to access
- Permissions and roles are tenant-specific
- API endpoints are available to add/remove users to/from tenants and set primary tenant

### Migration

To migrate from the single-tenant to the multi-tenant model, run:

```
bun scripts/migrate-to-multi-tenant.ts
```

This script will:
1. Create the necessary tables if they don't exist
2. Migrate existing user-tenant relationships
3. Set primary tenants for existing users
4. Optionally remove the old tenant_id column from the users table

### API Endpoints

- `POST /api/tenants/:tenantId/users` - Add a user to a tenant
- `DELETE /api/tenants/:tenantId/users/:userId` - Remove a user from a tenant
- `PUT /api/tenants/:tenantId/users/:userId/primary` - Set a tenant as the user's primary tenant

## Multi-Tenant User Features

The authentication system now supports enhanced multi-tenant user features:

### User Profiles

- **Enhanced User Profiles**: Users can now have extended profile information including avatar, title, bio, phone, location, social links, and skills
- **Profile API**: Updated API endpoints for managing enhanced user profiles
- **Tenant Customization**: Users can customize how tenants appear in their interface with display names, descriptions, colors, and icons

### User Preferences

- **Theme Preferences**: Users can select their preferred UI theme (light/dark)
- **Language Settings**: Support for multiple language preferences
- **Timezone & Date Format**: Users can set their preferred timezone and date/time formats
- **Accessibility Settings**: Store and apply user-specific accessibility preferences
- **Default Tenant**: Users can set which tenant should be their default when logging in

### Tenant Feature Flags

- **Feature Flags System**: Enable/disable features on a per-tenant basis
- **Feature Configuration**: Store configuration data for each feature flag
- **Bulk Operations**: Set multiple feature flags at once
- **Copy Between Tenants**: Copy feature flag settings from one tenant to another

### Multi-Tenant Management

- **Tenant Switching**: Improved support for users to switch between tenants
- **Tenant Visualization**: Custom display options for tenants in user interfaces
- **Tenant Organization**: Users can order and organize their tenants

### API Endpoints

#### User Preferences

- `GET /api/preferences` - Get user preferences
- `PUT /api/preferences` - Update user preferences
- `PUT /api/preferences/theme` - Update theme preference
- `PUT /api/preferences/default-tenant` - Set default tenant

#### Enhanced Profile

- `PUT /api/profile/enhanced` - Update enhanced user profile
- `GET /api/profile/tenants` - Get user tenants with settings
- `PUT /api/profile/tenants/{tenantId}` - Update user tenant settings

#### Tenant Feature Flags

- `GET /api/tenant-features/{tenantId}/features` - Get all feature flags for a tenant
- `GET /api/tenant-features/{tenantId}/features/{featureKey}` - Check if a feature is enabled
- `PUT /api/tenant-features/{tenantId}/features/{featureKey}` - Set feature flag
- `PUT /api/tenant-features/{tenantId}/features` - Bulk set feature flags
- `DELETE /api/tenant-features/{tenantId}/features/{featureKey}` - Delete feature flag
- `POST /api/tenant-features/{tenantId}/features/copy/{sourceTenantId}` - Copy feature flags

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) (>= 1.0.25)
- [Docker](https://www.docker.com/) and Docker Compose (optional)

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/honobp.git
   cd honobp
   ```

2. Install dependencies:
   ```bash
   bun install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   ```
   Edit the `.env` file to match your environment.

4. Initialize the database:
   ```bash
   bun db:init
   ```

5. Start the server:
   ```bash
   bun dev
   ```

### API Documentation

The API is documented using OpenAPI 3.0 specification. You can access the Swagger UI at `/docs` when the server is running.

To generate the OpenAPI documentation:

```bash
bun generate-docs
```

This will create:
- `docs/openapi.json` - The OpenAPI specification
- `docs/index.html` - The Swagger UI HTML page

You can also view the documentation by running the server and navigating to `/docs` in your browser.

## Environment Variables

- `PORT`: Server port (default: 3000)
- `NODE_ENV`: Environment (development, production, test)
- `DATABASE_URL`: PostgreSQL connection string
- `JWT_SECRET`: Secret key for JWT tokens
- `JWT_EXPIRES_IN`: JWT token expiration time
- `REDIS_URL`: Redis connection string
- `REDIS_TOKEN`: Redis authentication token (optional)
- `DEFAULT_TENANT_DOMAIN`: Default tenant domain
- `COOKIE_SECRET`: Secret for cookie signing (optional)
- `COOKIE_DOMAIN`: Domain for cookies (optional)
- `COOKIE_SECURE`: Whether to use secure cookies (optional)
- `APP_NAME`: Application name for WebAuthn
- `APP_URL`: Application URL for WebAuthn
- `MFA_ENABLED`: Enable/disable MFA globally
- `MFA_ISSUER`: Issuer name for TOTP
- `METRICS_ENABLED`: Enable/disable metrics collection (default: true)
- `METRICS_PORT`: Port for metrics server (default: 9091)
- `METRICS_EXPORTER`: Metrics exporter type (prometheus, mimir)
- `METRICS_ENDPOINT`: Endpoint for metrics exporter (for Mimir)
- `TRACING_ENABLED`: Enable/disable distributed tracing (default: true)
- `TRACING_EXPORTER`: Tracing exporter type (console, jaeger, zipkin, otlp)
- `TRACING_ENDPOINT`: Endpoint for tracing exporter
- `TRACING_SERVICE_NAME`: Service name for tracing (default: honobp)
- `TRACING_SERVICE_VERSION`: Service version for tracing (default: 1.0.0)
- `HEALTH_CHECK_ENABLED`: Enable/disable health checks (default: true)
- `LOG_LEVEL`: Logging level (DEBUG, INFO, WARN, ERROR, FATAL)
- `LOG_COLORS`: Enable/disable colored logs
- `LOKI_URL`: Loki endpoint for log aggregation
- `AUTO_RUN_MIGRATIONS`: Automatically run migrations on startup
- `API_RATE_LIMIT_WINDOW_MS`: Rate limit window in milliseconds
- `API_RATE_LIMIT_MAX`: Maximum requests per window
- `API_RATE_LIMIT_BLOCK_THRESHOLD`: Threshold for IP blocking
- `API_RATE_LIMIT_BLOCK_DURATION`: Duration of IP blocks in milliseconds
- `CORS_ORIGIN`: Allowed CORS origins (comma-separated)

## API Documentation

API documentation is available at `/docs` when the server is running. The OpenAPI specification is generated using `@hono/zod-openapi` and provides comprehensive documentation for all endpoints.

## Security Features

The API includes multiple security features to protect against common threats:

- **Content Security Policy**: Prevent XSS and data injection attacks
- **CORS Protection**: Configurable Cross-Origin Resource Sharing
- **Rate Limiting**: Prevent abuse with IP-based and user-based rate limits
- **CSRF Protection**: Prevent cross-site request forgery attacks
- **XSS Protection**: Multiple layers of cross-site scripting protection
- **SQL Injection Protection**: Parameterized queries and input validation
- **Secure Headers**: Comprehensive security headers
- **Attack Detection**: Detection and blocking of common attack patterns
- **Password Security**: Configurable password policies and breach detection

## Observability

The API includes comprehensive observability features to monitor and troubleshoot the application:

### LGTM Stack

The application integrates with the LGTM (Loki, Grafana, Tempo, Mimir) observability stack:

- **Loki**: Centralized log aggregation with label-based indexing
- **Grafana**: Unified visualization for metrics, logs, and traces
- **Tempo**: Distributed tracing with OpenTelemetry integration
- **Mimir**: Long-term storage for Prometheus metrics

See the [LGTM Stack Documentation](./observability/README.md) for details on setup and configuration.

### Metrics

Prometheus-compatible metrics are exposed at `/metrics` endpoint. Key metrics include:

- HTTP request counts and durations
- Active connections
- Authentication attempts
- Rate limit hits
- Error counts
- Redis operation durations
- WebSocket connections

Metrics can be stored in Mimir for long-term storage and querying.

A separate metrics server can be started on a different port:

```bash
bun run metrics
```

### Tracing

Distributed tracing is implemented using OpenTelemetry. The system supports multiple exporters:

- Console (default)
- Jaeger
- Zipkin
- OTLP (for Tempo integration)

Configure tracing via environment variables:

```
TRACING_ENABLED=true
TRACING_EXPORTER=otlp
TRACING_ENDPOINT=http://tempo:4318/v1/traces
```

### Logging

Structured logging with support for different log levels and formats. Logs can be sent to Loki for centralized storage and querying.

Configure logging via environment variables:

```
LOG_LEVEL=info
LOKI_URL=http://loki:3100/loki/api/v1/push
```

### Health Checks

Health check endpoints provide information about the application's status:

- `/health`: Detailed health status with component checks
- `/livez`: Kubernetes-compatible liveness probe
- `/readyz`: Kubernetes-compatible readiness probe

The health check system monitors:

- Database connectivity
- Redis connectivity
- Memory usage
- Overall application status

## Recent Improvements

- Enhanced WebSocket implementation with better security and reconnection support
- Improved rate limiting with configurable thresholds and IP blocking
- Enhanced security headers and protections
- Consolidated server implementation for better resource usage
- Added support for permission-based WebSocket notifications
- Improved error handling and logging
- Added attack detection and prevention mechanisms

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Multi-tenancy

honobp is designed with multi-tenancy at its core, allowing you to:

- Isolate data and users between tenants
- Configure tenant-specific settings and features
- Manage tenant-specific roles and permissions
- Provide tenant-level administration

## Examples

The `examples` directory contains sample code demonstrating how to use various features:

- `oauth-client.js`: Example OAuth 2.0 client implementation using the Authorization Code flow
- `device-flow-client.js`: Example OAuth 2.0 client implementation using the Device flow for IoT and CLI applications
- `websocket-client.js`: Example WebSocket client for real-time notifications

## Documentation

Detailed documentation is available in the `docs` directory: