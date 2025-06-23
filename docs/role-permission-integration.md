# Role and Permission Integration

This document explains how roles and permissions are integrated with other features in the application.

## Overview

The application implements a comprehensive role-based access control (RBAC) system that integrates with various features:

1. **File Access Control** - Role-based permissions for file operations
2. **Notification Management** - Permission-based access to notification templates and admin functions
3. **Job Management** - Tenant-specific permission checks for job operations
4. **Cross-tenant Access Control** - Permission-based access across tenant boundaries

## Permission Structure

Permissions follow a hierarchical structure:

```
<resource>:<action>:<scope>
```

Examples:
- `files:read` - Permission to read files
- `files:write` - Permission to write files
- `files:delete` - Permission to delete files
- `files:admin` - Administrative permission for files (implies all other file permissions)
- `files:read:own` - Permission to read only own files
- `files:read:others` - Permission to read files owned by other users
- `files:read:cross-tenant` - Permission to read files across tenant boundaries

## Role-Based File Access Control

Files can be protected with role-based access control:

1. **Basic Permission Checks** - Routes are protected with permission middleware
2. **Granular File Access** - File access is checked based on:
   - User's permissions
   - File ownership
   - Tenant boundaries
   - File tags

### Implementation

The `checkFileAccess` method in `FileService` performs these checks:

```typescript
public async checkFileAccess(
  fileId: string,
  userId: number,
  requiredPermission: string,
  tenantId?: number
): Promise<boolean> {
  // Check admin permissions
  // Check specific permissions
  // Check tenant access
  // Check ownership
  // Check tag-based restrictions
}
```

## Notification Permission Integration

Notifications have different permission levels:

1. **Basic User Access** - Users can view their own notifications
2. **Template Management** - Requires `notifications:manage-templates` permission
3. **Admin Functions** - Requires `notifications:admin` permission
4. **Tenant-wide Notifications** - Requires `notifications:tenant` permission

Routes are protected with appropriate permission middleware.

## Job Management with Tenant Permissions

Jobs are protected with context-aware permission checks:

1. **Basic Job Viewing** - Requires `admin.jobs.view` permission
2. **Job Management** - Requires `admin.jobs.manage` permission
3. **Tenant-specific Jobs** - Requires `tenant.jobs.view` permission with tenant context

The `contextPermissionMiddleware` is used to evaluate permissions with request context.

## Utility Functions for Complex Permission Scenarios

The `permissionUtils.ts` file provides utility functions for complex permission scenarios:

1. **checkResourceAccess** - Checks if a user has access to a resource based on complex rules
2. **checkCrossUserAccess** - Checks if a user can access resources owned by another user
3. **checkCrossTenantAccess** - Checks if a user can access resources in a different tenant

### Example Usage

```typescript
const accessResult = await checkResourceAccess(
  userId,
  'files',
  'read',
  { ownerId: fileOwnerId },
  tenantId
);

if (accessResult.granted) {
  // Allow access
} else {
  // Deny access
}
```

## Best Practices

1. **Use Permission Middleware** - Protect routes with appropriate permission middleware
2. **Check Ownership** - Always verify resource ownership for user-specific resources
3. **Consider Tenant Boundaries** - Implement proper tenant isolation with permission checks
4. **Cache Permission Results** - Use the permission cache for performance optimization
5. **Provide Detailed Error Messages** - Return clear error messages when permission is denied

## Permission Hierarchy

Permissions follow a hierarchy where more specific permissions take precedence:

1. **Global Admin** - `admin:all` grants access to everything
2. **Resource Admin** - `<resource>:admin` grants access to all actions on a resource
3. **Specific Action** - `<resource>:<action>` grants access to a specific action
4. **Scoped Action** - `<resource>:<action>:<scope>` grants access to a specific action with scope

## Conditional Permissions

The system supports conditional permissions based on context:

```typescript
// Example condition
{
  type: 'and',
  conditions: [
    { type: 'equals', field: 'userId', value: '${userId}' },
    { type: 'in', field: 'status', value: ['active', 'pending'] }
  ]
}
```

These conditions are evaluated at runtime against the request context. 