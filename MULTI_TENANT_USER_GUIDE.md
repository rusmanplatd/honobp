# Multi-Tenant User Management Guide

This guide explains how to use the enhanced multi-tenant user functionality that allows users to belong to multiple tenants simultaneously.

## Overview

The system requires users to belong to multiple tenants with the following features:

- **Required Multi-Tenant Membership**: Users must belong to at least one tenant
- **Primary Tenant**: Each user can have one primary tenant for default context
- **Tenant-Specific Settings**: Custom display names, colors, icons, and descriptions for each tenant
- **Flexible Management**: Add/remove users from tenants individually or in bulk
- **Rich Metadata**: Store custom attributes and settings per tenant-user relationship

## Database Schema

The system uses the existing `user_tenants` table with the following structure:

```sql
CREATE TABLE "user_tenants" (
    "tenant_id" char(26) NOT NULL,
    "user_id" char(26) NOT NULL,
    "is_primary" boolean DEFAULT false NOT NULL,
    "display_name" varchar(100),
    "description" text,
    "color" varchar(20),
    "icon" varchar(100),
    "order" integer DEFAULT 0,
    "attributes" jsonb DEFAULT '{}'::jsonb,
    "status" varchar(50) DEFAULT 'active' NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    "created_by" char(26),
    "updated_by" char(26),
    CONSTRAINT "user_tenants_tenant_id_user_id_pk" PRIMARY KEY("tenant_id","user_id")
);
```

## API Endpoints

### 1. Add User to Multiple Tenants

**POST** `/api/users/:id/tenants`

Add a user to multiple tenants with custom settings.

```json
{
  "tenantIds": ["tenant1", "tenant2", "tenant3"],
  "primaryTenantId": "tenant1",
  "displayNames": {
    "tenant1": "Work Account",
    "tenant2": "Personal Account",
    "tenant3": "Client Account"
  },
  "descriptions": {
    "tenant1": "Main work environment",
    "tenant2": "Personal projects"
  },
  "colors": {
    "tenant1": "#007bff",
    "tenant2": "#28a745"
  },
  "icons": {
    "tenant1": "🏢",
    "tenant2": "🏠"
  },
  "orders": {
    "tenant1": 1,
    "tenant2": 2
  },
  "status": "active"
}
```

**Response:**
```json
{
  "success": ["tenant1", "tenant2"],
  "failed": [
    {
      "tenantId": "tenant3",
      "reason": "Tenant not found"
    }
  ]
}
```

### 2. Get User's Tenants

**GET** `/api/users/:id/tenants`

Get detailed information about all tenants a user belongs to.

**Response:**
```json
{
  "userTenants": [
    {
      "tenantId": "tenant1",
      "isPrimary": true,
      "displayName": "Work Account",
      "description": "Main work environment",
      "color": "#007bff",
      "icon": "🏢",
      "order": 1,
      "status": "active",
      "attributes": {},
      "tenant": {
        "id": "tenant1",
        "name": "Acme Corp",
        "domain": "acme.com",
        "status": "active",
        "tier": "enterprise",
        "plan": "premium"
      }
    }
  ]
}
```

### 3. Set Primary Tenant

**PUT** `/api/users/:id/primary-tenant`

Set a user's primary tenant.

```json
{
  "tenantId": "tenant2"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Primary tenant updated successfully"
}
```

### 4. Get Users by Tenant

**GET** `/api/users/by-tenant/:tenantId`

Get all users belonging to a specific tenant with pagination.

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 100)
- `status` (optional): Filter by user status
- `search` (optional): Search by name or email

**Response:**
```json
{
  "users": [
    {
      "id": "user1",
      "name": "John Doe",
      "email": "john@example.com",
      "active": true,
      "emailVerified": true,
      "createdAt": "2024-01-01T00:00:00Z",
      "updatedAt": "2024-01-01T00:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

### 5. Update User Tenant Settings

**PUT** `/api/users/:id/tenant-settings`

Update a user's settings for a specific tenant.

```json
{
  "tenantId": "tenant1",
  "displayName": "Updated Work Account",
  "description": "Updated description",
  "color": "#6f42c1",
  "icon": "🏢",
  "order": 1
}
```

**Response:**
```json
{
  "success": true,
  "message": "User tenant settings updated successfully"
}
```

### 6. Remove User from Tenants

**DELETE** `/api/users/:id/tenants`

Remove a user from multiple tenants.

```json
{
  "tenantIds": ["tenant2", "tenant3"]
}
```

**Response:**
```json
{
  "success": ["tenant2", "tenant3"],
  "failed": []
}
```

## User Creation and Updates (Multi-Tenant Required)

### Create User (Multi-Tenant Required)

**POST** `/api/users`

**Note:** All users must be assigned to at least one tenant. The `tenantIds` field is required.

```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "password": "securepassword123",
  "roles": ["user"],
  "tenantIds": ["tenant1", "tenant2"],
  "primaryTenantId": "tenant1"
}
```

### Update User (Multi-Tenant Required)

**PUT** `/api/users/:id`

**Note:** When updating users, you must provide the complete list of tenant IDs.

```json
{
  "name": "Jane Smith Updated",
  "email": "jane.updated@example.com",
  "tenantIds": ["tenant1", "tenant2", "tenant3"],
  "primaryTenantId": "tenant2"
}
```

## Service Layer Methods

The `UserService` class provides the following new methods:

### `addUserToTenants(userId, tenantIds, options)`
Add a user to multiple tenants with custom options.

### `removeUserFromTenants(userId, tenantIds)`
Remove a user from multiple tenants.

### `setPrimaryTenant(userId, tenantId)`
Set a user's primary tenant.

### `getUserTenantsDetailed(userId)`
Get detailed information about all user's tenants.

### `getUsersByTenant(tenantId, options)`
Get users belonging to a specific tenant with pagination and filtering.

### `updateUserTenantSettings(userId, tenantId, data)`
Update user's settings for a specific tenant.

## Usage Examples

### JavaScript/Node.js

```javascript
// Add user to multiple tenants
const response = await fetch('/api/users/user123/tenants', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer YOUR_JWT_TOKEN'
  },
  body: JSON.stringify({
    tenantIds: ['tenant1', 'tenant2'],
    primaryTenantId: 'tenant1',
    displayNames: {
      'tenant1': 'Work',
      'tenant2': 'Personal'
    }
  })
});

// Get user's tenants
const userTenants = await fetch('/api/users/user123/tenants', {
  headers: { 'Authorization': 'Bearer YOUR_JWT_TOKEN' }
}).then(r => r.json());

// Set primary tenant
await fetch('/api/users/user123/primary-tenant', {
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer YOUR_JWT_TOKEN'
  },
  body: JSON.stringify({ tenantId: 'tenant2' })
});
```

### Python

```python
import requests

# Add user to multiple tenants
response = requests.post(
    'http://localhost:3000/api/users/user123/tenants',
    headers={
        'Content-Type': 'application/json',
        'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    json={
        'tenantIds': ['tenant1', 'tenant2'],
        'primaryTenantId': 'tenant1',
        'displayNames': {
            'tenant1': 'Work',
            'tenant2': 'Personal'
        }
    }
)

# Get user's tenants
user_tenants = requests.get(
    'http://localhost:3000/api/users/user123/tenants',
    headers={'Authorization': 'Bearer YOUR_JWT_TOKEN'}
).json()
```

## Best Practices

1. **Primary Tenant**: Always set a primary tenant for users with multiple tenants
2. **Status Management**: Use the status field to temporarily disable user-tenant relationships
3. **Ordering**: Use the order field to control the display order of tenants
4. **Customization**: Leverage display names, colors, and icons for better UX
5. **Bulk Operations**: Use bulk endpoints for better performance when managing multiple relationships

## Migration Notes

The existing database schema already supports multi-tenant users through the `user_tenants` table. No additional migrations are required.

**Important:** This system now requires all users to belong to at least one tenant. Single-tenant user creation is no longer supported.

## Security Considerations

- All endpoints require authentication
- Users can only access tenants they belong to
- Tenant isolation is maintained through middleware
- Role and permission checks are applied per tenant context

## Error Handling

The API returns detailed error information:

```json
{
  "success": ["tenant1"],
  "failed": [
    {
      "tenantId": "tenant2",
      "reason": "User already belongs to this tenant"
    }
  ]
}
```

## Performance Considerations

- Use pagination for large tenant user lists
- Indexes are in place for efficient queries
- Bulk operations are optimized for performance
- Consider caching for frequently accessed tenant relationships

## Troubleshooting

### Common Issues

1. **User not found in tenant**: Ensure the user-tenant relationship exists
2. **Primary tenant conflicts**: Only one tenant can be primary per user
3. **Duplicate relationships**: The system prevents duplicate user-tenant pairs
4. **Permission errors**: Check user permissions for the specific tenant

### Debug Tips

- Check the `user_tenants` table directly for relationship status
- Verify tenant and user IDs are valid
- Review middleware logs for authentication/authorization issues
- Use the detailed tenant information endpoint for debugging

## Support

For additional support or questions about the multi-tenant user functionality, please refer to the API documentation or contact the development team. 