# Enhanced Role & Permission System

This document outlines the enhanced role and permission features in HonoBP.

## Overview

The enhanced role and permission system introduces several new capabilities:

1. **Conditional Permissions**: Permissions that are only granted when specific conditions are met
2. **Permission Policies**: Collections of rules that can be assigned to roles
3. **Context-Aware Permission Checks**: Middleware that evaluates permissions based on request context
4. **Cross-Tenant Role Inheritance**: Roles that can be inherited across tenant hierarchies

## Conditional Permissions

Conditional permissions allow you to define dynamic permissions that are only granted when specific conditions are met.

### Key Features

- **Condition-Based Access**: Grant permissions only when specific conditions are met
- **Context Evaluation**: Evaluate conditions against request context
- **Flexible Conditions**: Support for various condition types (equals, contains, greater than, etc.)
- **Logical Operators**: Support for AND, OR, and NOT operators for complex conditions

### Condition Types

- `equals`: Check if a field equals a specific value
- `notEquals`: Check if a field does not equal a specific value
- `contains`: Check if an array field contains a specific value
- `greaterThan`: Check if a field is greater than a specific value
- `lessThan`: Check if a field is less than a specific value
- `and`: Combine multiple conditions with AND logic
- `or`: Combine multiple conditions with OR logic
- `not`: Negate a condition

### Example Conditions

```json
// User can only access their own profile
{
  "type": "equals",
  "field": "params.id",
  "value": "{{userId}}"
}

// User can only access resources in their tenant
{
  "type": "equals",
  "field": "tenantId",
  "value": "{{tenantId}}"
}

// User can only access resources they own or are assigned to
{
  "type": "or",
  "conditions": [
    {
      "type": "equals",
      "field": "ownerId",
      "value": "{{userId}}"
    },
    {
      "type": "contains",
      "field": "assignedUserIds",
      "value": "{{userId}}"
    }
  ]
}
```

## Permission Policies

Permission policies are collections of rules that can be assigned to roles. They provide a more flexible way to define permissions.

### Key Features

- **Rule-Based Permissions**: Define permissions as rules with resources, actions, and effects
- **Priority-Based Evaluation**: Policies are evaluated in order of priority
- **Tenant-Specific Policies**: Policies can be scoped to specific tenants
- **Bulk Assignment**: Assign multiple permissions at once by assigning a policy to a role

### Policy Structure

```json
{
  "name": "Content Editor Policy",
  "description": "Allows editing of content items",
  "tenantId": 1,
  "active": true,
  "priority": 10,
  "rules": [
    {
      "resource": "content",
      "action": "create",
      "effect": "allow"
    },
    {
      "resource": "content",
      "action": "update",
      "effect": "allow"
    },
    {
      "resource": "content",
      "action": "delete",
      "effect": "deny"
    }
  ]
}
```

## Context-Aware Permission Middleware

The context-aware permission middleware evaluates permissions based on the request context.

### Key Features

- **Request Context Evaluation**: Evaluate permissions based on the current request context
- **Automatic Context Building**: Automatically builds context from request data
- **Custom Context Functions**: Support for custom context building functions
- **Flexible Permission Checks**: Support for checking single permissions, any permissions, or all permissions

### Available Context Data

- `method`: The HTTP method of the request
- `path`: The path of the request
- `query`: The query parameters of the request
- `params`: The path parameters of the request
- `userId`: The ID of the authenticated user
- `tenantId`: The ID of the current tenant (if available)
- `headers`: Selected request headers (content-type, accept, user-agent)
- `timestamp`: The current timestamp

### Usage Examples

```typescript
// Check a single permission with context
app.get('/users/:id',
  contextPermissionMiddleware('users.view'),
  usersController.getUserById
);

// Check any of multiple permissions with context
app.post('/content',
  anyContextPermissionMiddleware(['content.create', 'content.manage']),
  contentController.createContent
);

// Check all permissions with context
app.put('/settings',
  allContextPermissionsMiddleware(['settings.view', 'settings.update']),
  settingsController.updateSettings
);

// Use a custom context function
app.delete('/projects/:id',
  contextPermissionMiddleware('projects.delete', (c) => ({
    projectId: c.req.param('id'),
    userId: c.get('userId'),
    isProjectOwner: checkProjectOwner(c.req.param('id'), c.get('userId'))
  })),
  projectsController.deleteProject
);
```

## Cross-Tenant Role Inheritance

Cross-tenant role inheritance allows roles to be inherited across tenant hierarchies.

### Key Features

- **Role Inheritance**: Child tenants can inherit roles from parent tenants
- **Permission Inheritance**: Inherited roles include all permissions from parent tenant
- **Role Synchronization**: Keep roles in sync with parent tenant
- **Role Overriding**: Override inherited roles with tenant-specific roles

### API Methods

- `getTenantRoles(tenantId, includeInherited)`: Get all roles for a tenant, optionally including inherited roles
- `getRoleByName(roleName, tenantId)`: Get a role by name, looking up parent tenants if not found
- `copyTenantRoles(sourceTenantId, targetTenantId)`: Copy roles from one tenant to another
- `inheritRolesFromParentTenant(tenantId)`: Inherit roles from parent tenant

## Database Schema

The enhanced role and permission system adds the following tables:

1. **Conditional Permissions Table**: Stores conditional permissions
   - `id`: Primary key
   - `role_id`: Reference to the role
   - `permission_id`: Reference to the permission
   - `condition`: JSON condition object
   - `description`: Optional description
   - `created_at`: Creation timestamp
   - `updated_at`: Update timestamp

2. **Permission Policies Table**: Stores permission policies
   - `id`: Primary key
   - `name`: Policy name
   - `description`: Optional description
   - `tenant_id`: Reference to the tenant (optional)
   - `active`: Whether the policy is active
   - `priority`: Policy priority (lower numbers = higher priority)
   - `rules`: JSON array of rules
   - `created_at`: Creation timestamp
   - `updated_at`: Update timestamp

3. **Role Policy Assignments Table**: Maps roles to policies
   - `role_id`: Reference to the role
   - `policy_id`: Reference to the policy
   - `created_at`: Creation timestamp

## API Endpoints

### Conditional Permissions

- `GET /api/conditional-permissions`: Get all conditional permissions
- `GET /api/conditional-permissions/:id`: Get a conditional permission by ID
- `POST /api/conditional-permissions`: Create a conditional permission
- `PUT /api/conditional-permissions/:id`: Update a conditional permission
- `DELETE /api/conditional-permissions/:id`: Delete a conditional permission
- `POST /api/conditional-permissions/:id/test`: Test a conditional permission against a context
- `GET /api/conditional-permissions/role/:roleId`: Get conditional permissions for a role

### Permission Policies

- `GET /api/permission-policies`: Get all permission policies
- `GET /api/permission-policies/:id`: Get a permission policy by ID
- `POST /api/permission-policies`: Create a permission policy
- `PUT /api/permission-policies/:id`: Update a permission policy
- `DELETE /api/permission-policies/:id`: Delete a permission policy
- `POST /api/permission-policies/assign`: Assign a policy to a role
- `POST /api/permission-policies/remove`: Remove a policy from a role
- `GET /api/permission-policies/role/:roleId`: Get policies assigned to a role 