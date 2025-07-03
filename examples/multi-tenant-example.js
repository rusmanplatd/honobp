// Multi-tenant User Management Example
// This example demonstrates how to use the new multi-tenant functionality

const API_BASE = 'http://localhost:3000/api';

// Example: Add a user to multiple tenants
async function addUserToMultipleTenants() {
  const userId = 'user_12345678901234567890123456';
  const tenantIds = [
    'tenant_12345678901234567890123456',
    'tenant_23456789012345678901234567',
    'tenant_34567890123456789012345678'
  ];

  const response = await fetch(`${API_BASE}/users/${userId}/tenants`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    body: JSON.stringify({
      tenantIds: tenantIds,
      primaryTenantId: 'tenant_12345678901234567890123456', // Set primary tenant
      displayNames: {
        'tenant_12345678901234567890123456': 'Work Account',
        'tenant_23456789012345678901234567': 'Personal Account',
        'tenant_34567890123456789012345678': 'Client Account'
      },
      descriptions: {
        'tenant_12345678901234567890123456': 'Main work environment',
        'tenant_23456789012345678901234567': 'Personal projects',
        'tenant_34567890123456789012345678': 'Client collaboration'
      },
      colors: {
        'tenant_12345678901234567890123456': '#007bff',
        'tenant_23456789012345678901234567': '#28a745',
        'tenant_34567890123456789012345678': '#ffc107'
      },
      icons: {
        'tenant_12345678901234567890123456': '🏢',
        'tenant_23456789012345678901234567': '🏠',
        'tenant_34567890123456789012345678': '🤝'
      },
      orders: {
        'tenant_12345678901234567890123456': 1,
        'tenant_23456789012345678901234567': 2,
        'tenant_34567890123456789012345678': 3
      },
      status: 'active'
    })
  });

  const result = await response.json();
  console.log('Add user to tenants result:', result);
  // Expected response:
  // {
  //   "success": ["tenant_12345678901234567890123456", "tenant_23456789012345678901234567", "tenant_34567890123456789012345678"],
  //   "failed": []
  // }
}

// Example: Get user's tenants with detailed information
async function getUserTenants() {
  const userId = 'user_12345678901234567890123456';

  const response = await fetch(`${API_BASE}/users/${userId}/tenants`, {
    method: 'GET',
    headers: {
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    }
  });

  const result = await response.json();
  console.log('User tenants:', result);
  // Expected response:
  // {
  //   "userTenants": [
  //     {
  //       "tenantId": "tenant_12345678901234567890123456",
  //       "isPrimary": true,
  //       "displayName": "Work Account",
  //       "description": "Main work environment",
  //       "color": "#007bff",
  //       "icon": "🏢",
  //       "order": 1,
  //       "status": "active",
  //       "attributes": {},
  //       "tenant": {
  //         "id": "tenant_12345678901234567890123456",
  //         "name": "Acme Corp",
  //         "domain": "acme.com",
  //         "status": "active",
  //         "tier": "enterprise",
  //         "plan": "premium"
  //       }
  //     }
  //   ]
  // }
}

// Example: Set user's primary tenant
async function setPrimaryTenant() {
  const userId = 'user_12345678901234567890123456';
  const tenantId = 'tenant_23456789012345678901234567';

  const response = await fetch(`${API_BASE}/users/${userId}/primary-tenant`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    body: JSON.stringify({
      tenantId: tenantId
    })
  });

  const result = await response.json();
  console.log('Set primary tenant result:', result);
  // Expected response:
  // {
  //   "success": true,
  //   "message": "Primary tenant updated successfully"
  // }
}

// Example: Get users by tenant with pagination
async function getUsersByTenant() {
  const tenantId = 'tenant_12345678901234567890123456';
  const page = 1;
  const limit = 20;
  const status = 'active';
  const search = 'john';

  const response = await fetch(
    `${API_BASE}/users/by-tenant/${tenantId}?page=${page}&limit=${limit}&status=${status}&search=${search}`,
    {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer YOUR_JWT_TOKEN'
      }
    }
  );

  const result = await response.json();
  console.log('Users by tenant:', result);
  // Expected response:
  // {
  //   "users": [
  //     {
  //       "id": "user_12345678901234567890123456",
  //       "name": "John Doe",
  //       "email": "john@example.com",
  //       "active": true,
  //       "emailVerified": true,
  //       "createdAt": "2024-01-01T00:00:00Z",
  //       "updatedAt": "2024-01-01T00:00:00Z"
  //     }
  //   ],
  //   "pagination": {
  //     "page": 1,
  //     "limit": 20,
  //     "total": 1,
  //     "totalPages": 1
  //   }
  // }
}

// Example: Update user tenant settings
async function updateUserTenantSettings() {
  const userId = 'user_12345678901234567890123456';
  const tenantId = 'tenant_12345678901234567890123456';

  const response = await fetch(`${API_BASE}/users/${userId}/tenant-settings`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    body: JSON.stringify({
      tenantId: tenantId,
      displayName: 'Updated Work Account',
      description: 'Updated work environment description',
      color: '#6f42c1',
      icon: '🏢',
      order: 1
    })
  });

  const result = await response.json();
  console.log('Update tenant settings result:', result);
  // Expected response:
  // {
  //   "success": true,
  //   "message": "User tenant settings updated successfully"
  // }
}

// Example: Remove user from multiple tenants
async function removeUserFromTenants() {
  const userId = 'user_12345678901234567890123456';
  const tenantIds = [
    'tenant_34567890123456789012345678'
  ];

  const response = await fetch(`${API_BASE}/users/${userId}/tenants`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    body: JSON.stringify({
      tenantIds: tenantIds
    })
  });

  const result = await response.json();
  console.log('Remove user from tenants result:', result);
  // Expected response:
  // {
  //   "success": ["tenant_34567890123456789012345678"],
  //   "failed": []
  // }
}

// Example: Create user with multiple tenants (REQUIRED)
async function createUserWithMultipleTenants() {
  const response = await fetch(`${API_BASE}/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    body: JSON.stringify({
      name: 'Jane Smith',
      email: 'jane@example.com',
      password: 'securepassword123',
      roles: ['user'],
      tenantIds: [
        'tenant_12345678901234567890123456',
        'tenant_23456789012345678901234567'
      ],
      primaryTenantId: 'tenant_12345678901234567890123456'
    })
  });

  const result = await response.json();
  console.log('Create user with multiple tenants result:', result);
}

// Example: Update user with multiple tenants (REQUIRED)
async function updateUserWithMultipleTenants() {
  const userId = 'user_12345678901234567890123456';

  const response = await fetch(`${API_BASE}/users/${userId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer YOUR_JWT_TOKEN'
    },
    body: JSON.stringify({
      name: 'Jane Smith Updated',
      email: 'jane.updated@example.com',
      tenantIds: [
        'tenant_12345678901234567890123456',
        'tenant_23456789012345678901234567',
        'tenant_45678901234567890123456789'
      ],
      primaryTenantId: 'tenant_23456789012345678901234567'
    })
  });

  const result = await response.json();
  console.log('Update user with multiple tenants result:', result);
}

// Run examples
async function runExamples() {
  console.log('=== Multi-tenant User Management Examples ===\n');

  try {
    console.log('1. Creating user with multiple tenants...');
    await createUserWithMultipleTenants();

    console.log('\n2. Adding user to additional tenants...');
    await addUserToMultipleTenants();

    console.log('\n3. Getting user tenants...');
    await getUserTenants();

    console.log('\n4. Setting primary tenant...');
    await setPrimaryTenant();

    console.log('\n5. Getting users by tenant...');
    await getUsersByTenant();

    console.log('\n6. Updating user tenant settings...');
    await updateUserTenantSettings();

    console.log('\n7. Updating user with multiple tenants...');
    await updateUserWithMultipleTenants();

    console.log('\n8. Removing user from tenants...');
    await removeUserFromTenants();

    console.log('\n=== Examples completed successfully ===');
  } catch (error) {
    console.error('Error running examples:', error);
  }
}

// Export functions for use in other modules
module.exports = {
  addUserToMultipleTenants,
  getUserTenants,
  setPrimaryTenant,
  getUsersByTenant,
  updateUserTenantSettings,
  removeUserFromTenants,
  createUserWithMultipleTenants,
  updateUserWithMultipleTenants,
  runExamples
};

// Run examples if this file is executed directly
if (require.main === module) {
  runExamples();
} 