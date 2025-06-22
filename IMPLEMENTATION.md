# Multi-Tenancy and SSO Implementation

This document provides an overview of the multi-tenancy and SSO implementation in the Hono BP API.

## Multi-Tenancy

### Database Schema

The multi-tenancy implementation starts with the database schema. The following tables were added or modified:

- `tenants`: Stores tenant information including name, domain, and settings
- `users`: Modified to include tenant reference
- `roles`: Modified to include tenant reference
- `permissions`: Modified to include tenant reference
- `sso_providers`: Stores SSO provider configurations per tenant

### Tenant Middleware

The tenant middleware (`src/middlewares/tenant.ts`) detects the current tenant based on the domain of the request. It:

1. Extracts the domain from the request
2. Looks up the tenant in the database
3. Sets the tenant in the request context
4. Falls back to the default tenant if no matching tenant is found

### Tenant Service

The tenant service (`src/services/tenant.service.ts`) provides methods for:

- Creating tenants
- Updating tenants
- Deleting tenants
- Finding tenants by domain
- Managing tenant settings

### Tenant Utilities

Utility functions in `src/utils/tenantUtils.ts` help with:

- Getting tenant information from the request context
- Formatting tenant-specific resource names
- Checking if a user belongs to a tenant
- Managing tenant-specific settings

## SSO Integration

### SSO Providers

SSO providers are configured per tenant and stored in the `sso_providers` table. Each provider includes:

- Name
- Provider type
- Client ID and secret
- Configuration JSON
- Tenant reference

### SSO Service

The SSO service (`src/services/sso.service.ts`) handles:

- Managing SSO provider configurations
- Authenticating users via SSO
- Provisioning users from external providers
- Mapping external user data to internal user records

### Authentication Flow

The authentication flow for SSO includes:

1. User initiates SSO authentication
2. System redirects to the external provider
3. External provider authenticates the user
4. External provider redirects back with user data
5. System provisions or updates the user
6. System issues a JWT token for the authenticated user

## Permission Caching

### Redis Integration

Permission data is cached in Redis to improve performance:

- Permissions are cached per user and tenant
- Cache is invalidated when permissions change
- Cache keys are formatted to include tenant information

### Permission Cache Utility

The permission cache utility (`src/utils/permissionCache.ts`) provides:

- Methods for storing permissions in Redis
- Methods for retrieving permissions from Redis
- Cache invalidation functions

## User Profile Management

### Profile Controller

The profile controller (`src/controllers/profile.controller.ts`) provides:

- Endpoints for retrieving user profile information
- Endpoints for updating user profile information
- Password change functionality

## API Documentation

The API documentation is generated using OpenAPI and Swagger UI:

- OpenAPI schema is defined in `src/utils/swagger.ts`
- Swagger UI is available at `/docs`
- API endpoints are documented with OpenAPI annotations

## Environment Configuration

Environment variables are defined in `.env.example` and include:

- Database connection string
- JWT configuration
- Redis configuration
- Tenant settings
- Cookie settings

## Docker Configuration

Docker configuration includes:

- PostgreSQL database
- Redis cache
- Application container
- Network configuration for service communication

## Performance and Security Improvements

### Rate Limiting

Rate limiting has been implemented to protect API endpoints from abuse:

- Global rate limiting for all API endpoints
- Specific rate limits for sensitive operations (auth, user creation)
- Redis-based implementation with memory fallback
- Customizable limits per tenant
- Rate limit headers in responses

### Structured Logging

A structured logging system has been implemented:

- Different log levels (DEBUG, INFO, WARN, ERROR, FATAL)
- JSON-formatted logs with metadata
- Request ID tracking across logs
- Color-coded logs in development
- Environment-based log level configuration

### Error Handling

Error handling has been improved:

- Standardized error responses
- Detailed error logging
- Request ID in error responses
- Different error types for better client handling
- Environment-aware error details (limited in production)

### Caching Improvements

Permission caching has been enhanced:

- Memory cache fallback when Redis is unavailable
- Better cache invalidation strategies
- Tenant-specific cache keys
- Optimized cache operations
- Reduced database queries

### Security Enhancements

Security has been strengthened:

- Content Security Policy headers
- CSRF protection
- XSS protection headers
- HSTS headers in production
- Clickjacking protection
- Referrer Policy configuration
- Permissions Policy configuration

## Implementation Details

### Core Technologies

- **Runtime**: [Bun](https://bun.sh/) - A fast JavaScript runtime with built-in package management
- **Framework**: [Hono](https://hono.dev/) - A small, simple, and ultrafast web framework
- **Database**: PostgreSQL with [Drizzle ORM](https://orm.drizzle.team/)
- **Authentication**: JWT, OAuth 2.0, WebAuthn
- **Validation**: [Zod](https://zod.dev/)
- **API Documentation**: OpenAPI with Swagger UI
- **Observability**: Prometheus, OpenTelemetry, structured logging

### Features

#### Multi-tenancy

The application supports multi-tenant architecture with complete isolation between tenants:

- Each tenant has its own users, roles, and permissions
- Database queries are automatically filtered by tenant ID
- JWT tokens include tenant information
- API routes enforce tenant isolation

#### Authentication & Authorization

- JWT-based authentication with refresh tokens
- Role-based access control (RBAC)
- Permission-based authorization
- SSO integration (OAuth 2.0)
- MFA support (TOTP)
- WebAuthn support

#### Rate Limiting

- Redis-based rate limiter with memory fallback
- Different rate limits for various endpoints:
  - General API rate limiting
  - Stricter limits for authentication endpoints
  - Limits for user creation to prevent abuse
- Rate limit headers in responses

#### Error Handling

- Structured error responses with consistent format
- Request ID tracking for better debugging
- Environment-aware error details (limited in production)
- Centralized error handling middleware

#### Logging

- Comprehensive logging system with multiple levels (DEBUG, INFO, WARN, ERROR, FATAL)
- Color-coded logs for development
- Request-specific loggers with metadata
- Structured JSON logs for production

#### Security

- Security headers middleware:
  - Content Security Policy (CSP)
  - X-Content-Type-Options
  - X-Frame-Options
  - Referrer-Policy
  - Permissions-Policy
- HSTS for production environments
- Protection against XSS, CSRF, and clickjacking
- Secure cookie settings

#### Caching

- Redis-based caching with memory fallback
- Permission caching for improved performance
- Efficient cache invalidation strategies
- Tenant-specific cache keys

#### Observability

- **Metrics Collection**:
  - Prometheus-compatible metrics
  - HTTP request metrics (count, duration)
  - Redis operation metrics
  - Authentication metrics
  - Error metrics
  - Custom business metrics
  - Separate metrics server on a dedicated port

- **Distributed Tracing**:
  - OpenTelemetry integration
  - Request tracing across services
  - Redis operation tracing
  - Span attributes for context
  - Support for multiple exporters (console, Jaeger, Zipkin, OTLP)
  - Trace context propagation
  - Server-Timing headers

- **Health Checks**:
  - Detailed health status endpoint
  - Component-level health reporting
  - Kubernetes-compatible liveness and readiness probes
  - Memory usage monitoring
  - Database connectivity checks
  - Redis connectivity checks
  - Status classification (UP, DOWN, DEGRADED)

- **Operational Improvements**:
  - Graceful shutdown handling
  - Improved error monitoring
  - Separate metrics server
  - Process monitoring
  - Uncaught exception handling
  - Unhandled promise rejection handling
  - Path normalization for metrics cardinality reduction

### Project Structure

```
src/
  ├── config/        # Configuration and environment variables
  ├── controllers/   # Request handlers
  ├── db/            # Database setup and schema
  ├── middlewares/   # Middleware functions
  ├── routes/        # API routes
  ├── services/      # Business logic
  ├── types/         # TypeScript type definitions
  └── utils/         # Utility functions
      ├── logger.ts         # Logging utility
      ├── metrics.ts        # Prometheus metrics
      ├── tracing.ts        # OpenTelemetry tracing
      ├── errorHandler.ts   # Error handling
      └── permissionCache.ts # Caching utility
```

### Database Schema

The database uses Drizzle ORM with PostgreSQL. Key tables include:

- `tenants` - Tenant information
- `users` - User accounts
- `roles` - User roles
- `permissions` - Available permissions
- `role_permissions` - Mapping between roles and permissions
- `user_roles` - Mapping between users and roles
- `mfa_devices` - MFA device information
- `webauthn_devices` - WebAuthn device information

### API Endpoints

The API is organized into the following routes:

- `/api/auth` - Authentication endpoints
- `/api/users` - User management
- `/api/roles` - Role management
- `/api/permissions` - Permission management
- `/api/tenants` - Tenant management
- `/api/profile` - User profile management
- `/api/mfa` - MFA management
- `/api/webauthn` - WebAuthn management
- `/api/sso` - SSO management
- `/health` - Health check endpoints
- `/livez` - Kubernetes liveness probe
- `/readyz` - Kubernetes readiness probe
- `/metrics` - Prometheus metrics endpoint

API documentation is available at `/docs` using Swagger UI.

### Observability Implementation Details

#### Metrics

The metrics system uses `prom-client` to collect and expose Prometheus-compatible metrics. Key metrics include:

- `http_requests_total` - Counter for HTTP requests by method, path, status, and tenant
- `http_request_duration_ms` - Histogram for HTTP request duration
- `active_connections` - Gauge for active connections
- `redis_operation_duration_ms` - Histogram for Redis operation duration
- `authentication_total` - Counter for authentication attempts
- `rate_limit_total` - Counter for rate limit hits
- `error_total` - Counter for errors
- `mfa_total` - Counter for MFA attempts
- `webauthn_total` - Counter for WebAuthn operations
- `sso_total` - Counter for SSO operations

Default metrics (CPU, memory, etc.) are also collected automatically.

#### Tracing

The tracing system uses OpenTelemetry to provide distributed tracing capabilities. Features include:

- Automatic instrumentation for HTTP and Redis
- Custom span creation for business operations
- Error tracking in spans
- Context propagation between services
- Support for multiple exporters (console, Jaeger, Zipkin, OTLP)
- Server-Timing headers for browser integration

#### Health Checks

The health check system provides detailed status information about the application and its dependencies:

- Overall application status (UP, DOWN, DEGRADED)
- Database health with response time
- Redis health with response time
- Memory usage with thresholds for degraded status
- Kubernetes-compatible liveness and readiness probes
- Component-level status reporting

#### Logging

The logging system provides structured logs with different levels and contextual information:

- Log levels: DEBUG, INFO, WARN, ERROR, FATAL
- Request ID correlation
- Tenant ID context
- Color-coded logs for development
- JSON formatting for production
- Error stack traces
- Performance metrics

## Multi-tenant User Implementation

### Overview

The multi-tenant user feature allows users to belong to multiple tenants simultaneously. This is a significant enhancement over the previous model where a user could only belong to a single tenant.

### Key Components

1. **Database Schema Changes**
   - Removed `tenantId` from the `users` table
   - Added a new `user_tenants` junction table with a many-to-many relationship
   - Added `isPrimary` flag to designate one tenant as the user's primary tenant

2. **Authentication Updates**
   - JWT tokens now include `tenantIds` array, `primaryTenantId`, and `currentTenantId`
   - Users can specify which tenant they want to access during login
   - Auth middleware checks if user belongs to the requested tenant

3. **Tenant Management**
   - New API endpoints for adding/removing users to/from tenants
   - Endpoint for setting a user's primary tenant
   - Updated tenant middleware to work with multi-tenant users

4. **Migration Path**
   - Migration script to transition from single-tenant to multi-tenant model
   - Preserves existing user-tenant relationships
   - Sets primary tenant for existing users

### Benefits

- Users can access multiple organizations/tenants with a single account
- Organizations can share users without duplicating accounts
- Simplified user management for multi-organization scenarios
- Better support for B2B SaaS applications

### Technical Details

- The `userTenants` table stores the many-to-many relationship
- Each user can have only one primary tenant (enforced by the application)
- When a user is removed from their primary tenant, another tenant is automatically set as primary
- Tenant-specific permissions are preserved with the existing role-based permission system

## Enhanced Multi-Tenant User Features

The multi-tenant user support has been further enhanced with the following features:

### User Preferences System

A dedicated user preferences system has been implemented to store user-specific settings:

- **Theme preferences**: Light/dark mode and other UI theme settings
- **Language preferences**: User interface language settings
- **Timezone and date format**: User's preferred timezone and date/time display formats
- **Accessibility settings**: Store and apply user-specific accessibility preferences
- **Default tenant**: Users can set which tenant should be their default when logging in

The preferences are stored in a dedicated `user_preferences` table and are accessible via API endpoints.

### Enhanced User Profiles

The user profile system has been enhanced with additional fields:

- **Avatar**: User profile pictures
- **Title**: Professional title or role
- **Bio**: User biography or description
- **Contact information**: Phone number and location
- **Social links**: Links to social media profiles
- **Skills**: List of user skills or expertise areas

These fields are stored directly in the `users` table and can be accessed and updated via the profile API.

### Tenant Customization

Users can now customize how tenants appear in their interface:

- **Display name**: Custom name for the tenant (visible only to the user)
- **Description**: Custom description for the tenant
- **Color**: Color coding for tenant identification
- **Icon**: Custom icon for the tenant
- **Order**: Custom ordering of tenants in the UI

These customizations are stored in the `user_tenants` junction table, making them specific to each user-tenant relationship.

### Tenant Feature Flags

A feature flags system has been implemented to enable or disable features on a per-tenant basis:

- **Feature flags**: Enable/disable specific features for each tenant
- **Feature configuration**: Store configuration data for each feature
- **Bulk operations**: Set multiple feature flags at once
- **Copy between tenants**: Copy feature flag settings from one tenant to another

Feature flags are stored in a dedicated `tenant_feature_flags` table and are accessible via API endpoints.

### Migration Path

To migrate existing systems to the enhanced features:

1. Run the migration script: `bun run migrate:enhanced-features`
2. This will:
   - Create the necessary database tables and fields
   - Set up default preferences for existing users
   - Configure default display names for user tenants

### API Design

The enhanced features are accessible through the following API endpoints:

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
