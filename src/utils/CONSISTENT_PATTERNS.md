# Consistent Patterns Guide

This guide outlines the standard patterns to follow when developing components in our application. Adhering to these patterns ensures consistency, maintainability, and improved developer experience.

## Table of Contents

1. [Controller Patterns](#controller-patterns)
2. [Service Patterns](#service-patterns)
3. [Schema Patterns](#schema-patterns)
4. [Route Patterns](#route-patterns)
5. [Error Handling Patterns](#error-handling-patterns)
6. [Response Format Patterns](#response-format-patterns)
7. [Template Files](#template-files)

## Controller Patterns

Controllers handle HTTP requests and responses. They should:

- **Use function exports**: Always use function exports for controllers: `export async function controllerName(c: Context)`
- **Avoid class-based controllers**: Do not use class structures for controllers
- **Use `validateRequestAndThrow()` utility**: For validating request bodies
- **Use helper functions**: For error responses (badRequestResponse, errorResponse, etc.)
- **Use `handleControllerError`**: For consistent error handling in catch blocks
- **Use wrapper format**: Always use `{ success: boolean, data: any }` for success responses

### Validation Pattern

Use the `validateRequestAndThrow()` utility for clean validation:

```typescript
const data = await validateRequestAndThrow(c, schema);
```

### Error Handling Pattern

Use helper functions instead of throwing HTTPException directly:

```typescript
try {
  // Controller logic here
  if (!tenantId) {
    return badRequestResponse(c, "Tenant ID is required");
  }
  
  if (!resource) {
    return notFoundResponse(c, "Resource not found");
  }
  
  return successResponse(c, result);
} catch (error) {
  return handleControllerError(c, error, "resource operation");
}
```

### Complete Controller Example

```typescript
export async function updateUserPreferences(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    
    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }
    
    const data = await validateRequestAndThrow(c, updatePreferencesSchema);
    
    // Update preferences
    const updatedPreferences = await userPreferencesService.updateUserPreferences(
      userId,
      data,
      tenantId
    );
    
    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update preferences", 500);
    }
    
    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "user preferences update");
  }
}
```

## Service Patterns

Services contain business logic and data access. They should:

- **Use class structure**: For complex services with state
- **Use function exports**: For simple utility services
- **Be consistent**: Don't mix both patterns in the same service
- **Throw specific errors**: For exceptional cases
- **Return null**: For not-found cases
- **Always log errors**: Include context with the error
- **Use Drizzle ORM**: Prefer native Drizzle methods over manual SQL
- **Use transactions**: For multi-step operations
- **Handle errors properly**: Catch and log database errors

## Schema Patterns

Schemas define validation and OpenAPI documentation. They should:

- **Use `.optional()`**: For optional fields
- **Be consistent**: Use the same patterns for similar field types
- **Define response schemas**: Always define response schemas for OpenAPI
- **Group related schemas**: Keep related schemas in the same file
- **Export all schemas**: Export schemas used in routes
- **Add JSDoc comments**: For complex schemas

## Route Patterns

Routes define API endpoints and their specifications. They should:

- **Use OpenAPIHono**: With createRoute pattern
- **Apply middleware consistently**: In the order: auth, tenant, permission
- **Import schemas**: Use imported schemas, avoid inline schemas
- **Use imported schemas**: For validation
- **Be consistent**: Use same validation patterns across similar routes
- **Define error responses**: Use consistent error response schemas

Example:

```typescript
router.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Resources'],
    summary: 'Get resource by ID',
    description: 'Returns a specific resource by its ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdParamSchema
    },
    responses: {
      200: {
        description: 'Resource retrieved successfully',
        content: {
          'application/json': {
            schema: resourceResponseSchema
          }
        }
      },
      404: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.getResourceById
);
```

## Error Handling Patterns

Error handling should be consistent across the application:

- **Use helper functions**: For standard error responses (badRequestResponse, notFoundResponse, etc.)
- **Use `handleControllerError`**: For consistent error handling in catch blocks
- **Always log errors**: Include error message and stack trace
- **Use standard error response format**: `{ success: false, message: string }`

Available helper functions:
- `badRequestResponse(c, message)` - 400 Bad Request
- `unauthorizedResponse(c, message)` - 401 Unauthorized
- `forbiddenResponse(c, message)` - 403 Forbidden
- `notFoundResponse(c, message)` - 404 Not Found
- `errorResponse(c, message, status)` - Custom error status
- `handleControllerError(c, error, resourceName)` - Standardized error handling

## Response Format Patterns

All API responses should follow a consistent format:

- **Success responses**: `{ success: true, data: any }`
- **Error responses**: `{ success: false, message: string, errors?: string[] }`
- **Use appropriate HTTP status codes**

Available response helpers:
- `successResponse(c, data, status = 200)` - Success responses
- `createdResponse(c, data)` - 201 Created responses

## Template Files

Template files are provided as references for creating new components:

- `src/utils/controllerTemplate.ts`: Template for controllers
- `src/utils/serviceTemplate.ts`: Template for services
- `src/utils/schemaTemplate.ts`: Template for schemas
- `src/utils/routeTemplate.ts`: Template for routes

## Implementation Guidelines

### Before (inconsistent validation):
```typescript
export async function updateUserPreferences(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updatePreferencesSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const validData = validationResult.data;
    
    // Update preferences
    const updatedPreferences = await userPreferencesService.updateUserPreferences(
      userId,
      validData,
      tenantId
    );
    
    if (!updatedPreferences) {
      return c.json({
        success: false,
        message: 'Failed to update preferences',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: updatedPreferences,
    });
  } catch (error) {
    logger.error('Error updating user preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to update preferences' });
  }
}
```

### After (using validateRequestAndThrow and helper functions):
```typescript
export async function updateUserPreferences(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    
    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }
    
    const data = await validateRequestAndThrow(c, updatePreferencesSchema);
    
    // Update preferences
    const updatedPreferences = await userPreferencesService.updateUserPreferences(
      userId,
      data,
      tenantId
    );
    
    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update preferences", 500);
    }
    
    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "user preferences update");
  }
}
```

## Key Differences

1. **Validation**: Use `validateRequestAndThrow()` for clean, simple validation
2. **Error Handling**: Use helper functions instead of throwing HTTPException directly
3. **Consistency**: All controllers follow the same pattern with helper functions
4. **Simplicity**: Cleaner code with less boilerplate
5. **Response Format**: Use helper functions for consistent response formatting 