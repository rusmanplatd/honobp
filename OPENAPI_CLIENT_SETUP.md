# OpenAPI Client Generation Setup

This document explains the OpenAPI documentation and client generation setup for HonoBP.

## Overview

The HonoBP project now has a complete OpenAPI documentation and client generation pipeline that includes:

1. **Automatic OpenAPI specification generation** from route definitions
2. **TypeScript client generation** using openapi-generator-cli
3. **Comprehensive example usage** for the generated client
4. **Working documentation endpoint** at `/docs`

## Available Commands

### Documentation Generation

```bash
# Generate OpenAPI documentation
bun run generate-docs
```

This command:
- Scans all route files in `src/routes/`
- Collects OpenAPI specifications from each route
- Generates a complete OpenAPI JSON file at `public/docs/openapi.json`
- Creates HTML documentation at `public/docs/index.html`
- Copies Swagger UI assets for interactive documentation

### Client Generation

```bash
# Generate both docs and TypeScript client
bun run generate-client

# Generate only the TypeScript client (requires existing OpenAPI spec)
bun run generate-openapi-client
```

These commands:
- Generate TypeScript fetch-based client using openapi-generator-cli
- Output client to `src/generated/openapi-client/`
- Include comprehensive type definitions for all API endpoints
- Provide strongly-typed API classes for each service

## Generated Client Structure

The generated client includes:

```
src/generated/openapi-client/
├── src/
│   ├── apis/           # API classes (AuthenticationApi, UsersApi, etc.)
│   ├── models/         # TypeScript interfaces for all data models
│   ├── runtime.ts      # Core runtime functionality
│   └── index.ts        # Main exports
├── package.json        # Client package configuration
├── tsconfig.json       # TypeScript configuration
└── README.md          # Generated documentation
```

### Available API Classes

The client provides the following API classes:

- **AuthenticationApi** - Login, registration, MFA, OAuth
- **UsersApi** - User management and profiles
- **TenantsApi** - Multi-tenant organization management
- **RolesApi** - Role-based access control
- **PermissionsApi** - Permission management
- **NotificationsApi** - Notification system
- **JobsApi** - Background job management
- **CacheApi** - Caching operations
- **HealthApi** - Health checks and monitoring
- **SystemMetricsApi** - System performance metrics
- **WebPushApi** - Web push notifications
- **WebAuthnApi** - WebAuthn authentication
- And many more...

## Usage Example

Here's a basic example of using the generated client:

```typescript
import { 
  AuthenticationApi, 
  UsersApi, 
  Configuration 
} from '../src/generated/openapi-client/src/index.js';

// Configure the client
const config = new Configuration({
  basePath: 'http://localhost:3000',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Initialize API clients
const authApi = new AuthenticationApi(config);
const usersApi = new UsersApi(config);

// Authenticate
const loginResponse = await authApi.apiAuthLoginPost({
  apiAuthLoginPostRequest: {
    email: 'user@example.com',
    password: 'password123'
  }
});

// Update configuration with token
if (loginResponse.data?.accessToken) {
  config.accessToken = loginResponse.data.accessToken;
}

// Use authenticated endpoints
const users = await usersApi.apiUsersGet({
  page: 1,
  limit: 10
});
```

## Comprehensive Example

A complete example with authentication, user management, notifications, and error handling is available at:

```
examples/openapi-client-example.js
```

This example demonstrates:
- Authentication flow
- User management operations
- Tenant management
- Role management
- Notification handling
- Error handling
- Advanced configuration with custom middleware

## Features

### Type Safety
- Full TypeScript support with generated interfaces
- Compile-time validation of API calls
- Auto-completion in IDEs

### Authentication
- Automatic Bearer token handling
- Support for multiple authentication methods
- Token refresh capabilities

### Error Handling
- Structured error responses
- HTTP status code handling
- Custom error types

### Configuration
- Flexible configuration options
- Custom headers and middleware
- Environment-specific settings

### Documentation
- Interactive Swagger UI at `/docs`
- Complete API reference
- Request/response examples

## Development Workflow

1. **Define API routes** using Hono with OpenAPI decorators
2. **Generate documentation** with `bun run generate-docs`
3. **Generate client** with `bun run generate-client`
4. **Use the client** in your frontend or other services
5. **Iterate** as you add new endpoints

## API Documentation Access

Once the server is running, you can access the interactive API documentation at:

```
http://localhost:3000/docs
```

This provides:
- Interactive API explorer
- Request/response examples
- Authentication testing
- Schema validation

## Notes

### OpenAPI Specification
- The OpenAPI spec is automatically generated from route definitions
- All endpoints include proper request/response schemas
- Authentication requirements are documented
- Error responses are included

### Client Generation
- Uses openapi-generator-cli for reliable generation
- Supports TypeScript with modern ES6+ features
- Includes runtime type checking
- Compatible with Node.js and browser environments

### Alternative Tools
- We initially attempted to use orval but encountered compatibility issues with the generated OpenAPI specification
- openapi-generator-cli proved to be more reliable and feature-complete for this project

## Troubleshooting

### Common Issues

1. **Missing schemas**: Ensure all route files properly export their OpenAPI schemas
2. **Import errors**: Check that all route imports are correctly resolved
3. **Type errors**: Regenerate the client after API changes

### Debugging

- Check the generated OpenAPI spec at `public/docs/openapi.json`
- Verify route definitions include proper OpenAPI decorators
- Ensure all dependencies are installed

## Future Enhancements

Potential improvements include:
- Automatic client regeneration on API changes
- SDK publishing to npm
- Additional client language support
- Integration with CI/CD pipelines 