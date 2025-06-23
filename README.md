# Hono BP

Hono BP is a boilerplate for building APIs with [Hono](https://hono.dev/) and [Bun](https://bun.sh/).

## Features

- **Authentication**: JWT-based authentication with refresh tokens
- **Authorization**: Role-based access control (RBAC) with permissions
- **Multi-tenancy**: Support for multiple tenants with isolation
- **Email Verification**: Email verification system with token generation
- **Password Security**: Password security features (strength validation, breach detection)
- **MFA**: Multi-factor authentication support
- **WebAuthn**: WebAuthn support for passwordless authentication
- **SSO**: Single Sign-On with OAuth 2.0 and OpenID Connect
- **WebSockets**: Real-time communication with WebSockets
- **Notifications**: Notification system for real-time updates
- **Observability**: Logging, metrics, and tracing with OpenTelemetry
- **Rate Limiting**: Request rate limiting with Redis
- **File Storage**: Secure file management with metadata and access control
  - File upload and download with metadata
  - Content-based deduplication
  - Tenant and user isolation
  - Tag-based organization and search
  - MIME type validation and detection
- **Caching System**: Advanced caching system with Redis and in-memory fallback
  - Tag-based cache invalidation
  - Cache statistics and monitoring
  - Event-driven cache architecture
  - Stale-while-revalidate support
  - Cache middleware with extensive configuration options
  - Cache service for higher-level operations
  - Cache dashboard for monitoring
- **Database**: PostgreSQL with Drizzle ORM
- **Migrations**: Database migrations with Drizzle Kit
- **Validation**: Request validation with Zod
- **Documentation**: API documentation with OpenAPI and Swagger UI
- **Testing**: Testing with Bun's built-in test runner
- **Docker**: Docker and Docker Compose support
- **CI/CD**: GitHub Actions workflows
- **Optimized Build System**: Advanced build optimization for production deployments

## Tenant, User, and Role Features

HonoBP includes advanced tenant, user, and role management features:

- **Hierarchical Tenants**: Support for parent-child tenant relationships with settings inheritance
- **Tenant-Specific User Attributes**: Store custom attributes for users per tenant
- **Cross-Tenant Role Inheritance**: Inherit roles and permissions across tenant hierarchy
- **Feature Flag Inheritance**: Centralized feature management with inheritance from parent tenants

For more details, see [Tenant, User, and Role Improvements](docs/tenant-user-role-improvements.md).

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) >= 1.0.0
- [Docker](https://www.docker.com/) (optional, for PostgreSQL)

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

3. Create a `.env` file:

```bash
cp .env.example .env
```

4. Start PostgreSQL with Docker:

```bash
docker-compose -f docker-compose.dev.yml up -d
```

5. Generate and run migrations:

```bash
# Generate a new migration based on schema changes
bun run db:generate-migration

# Apply migrations to the database
bun run db:migrate
```

6. Start the server:

```bash
bun run dev
```

## Building for Production

HonoBP includes several build options for different deployment scenarios:

### Standard Build

```bash
bun run build
```

This creates a basic build in the `dist` directory.

### Optimized Build

```bash
bun run build:optimized
```

This build process:
- Cleans the dist directory
- Bundles the application with Bun
- Copies static assets
- Optimizes for development environment

### Production Build

```bash
bun run build:production
```

This build process:
- Performs all optimized build steps
- Minifies the output
- Creates a production-ready package.json
- Optimizes for production deployment

### Running the Production Build

```bash
cd dist
bun start
```

## Usage

### Authentication

```bash
# Register a new user
curl -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"email": "user@example.com", "password": "Password123!"}'

# Login
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email": "user@example.com", "password": "Password123!"}'
```

### Caching

```bash
# Set a cache item
curl -X POST http://localhost:3000/api/cache -H "Content-Type: application/json" -H "Authorization: Bearer YOUR_TOKEN" -d '{"key": "user:123", "value": {"id": 123, "name": "John Doe"}, "ttl": 3600, "tags": ["users", "premium"]}'

# Get a cache item
curl -X GET http://localhost:3000/api/cache/user:123 -H "Authorization: Bearer YOUR_TOKEN"

# Invalidate cache by tag
curl -X DELETE http://localhost:3000/api/cache/tag/premium -H "Authorization: Bearer YOUR_TOKEN"

# View cache dashboard
open http://localhost:3000/health/cache-dashboard
```

### API Documentation

API documentation is available at:

```
http://localhost:3000/docs
```

## Documentation

Detailed documentation is available in the `docs` directory:

- [Architecture](docs/architecture/routes-controllers.md)
- [Caching System](docs/caching-system.md)

## Database Migrations

HonoBP uses Drizzle ORM for database operations and Drizzle Kit for migrations.

### Generating Migrations

When you make changes to the database schema (in `src/db/schema.ts`), you need to generate a new migration:

```bash
bun run db:generate-migration
```

This will create a new SQL migration file in the `drizzle` directory.

### Running Migrations

To apply pending migrations to your database:

```bash
bun run db:migrate
```

### Database Initialization

For a fresh setup, you can initialize the database with:

```bash
bun run db:init
```

## Examples

Example clients are available in the `examples` directory:

- [OAuth Client](examples/oauth-client.js)
- [WebSocket Client](examples/websocket-client.js)
- [Cache Client](examples/cache-client.js)
- [Device Flow Client](examples/device-flow-client.js)

## License

This project is licensed under the MIT License - see the LICENSE file for details.
