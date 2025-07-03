/**
 * Example usage of the generated OpenAPI client
 * 
 * This example demonstrates how to use the TypeScript client generated from the OpenAPI specification
 * to interact with the HonoBP API.
 */

import { 
  AuthenticationApi, 
  UsersApi, 
  TenantsApi, 
  RolesApi, 
  NotificationsApi,
  Configuration,
  ConfigurationParameters 
} from '../src/generated/openapi-client/src/index.js';

// Configuration for the API client
const config = new Configuration({
  basePath: 'http://localhost:3000',
  // Add authentication token after login
  accessToken: undefined,
  // Custom headers
  headers: {
    'Content-Type': 'application/json',
  },
});

// Initialize API clients
const authApi = new AuthenticationApi(config);
const usersApi = new UsersApi(config);
const tenantsApi = new TenantsApi(config);
const rolesApi = new RolesApi(config);
const notificationsApi = new NotificationsApi(config);

/**
 * Example: Authentication flow
 */
async function authenticateUser() {
  try {
    console.log('🔐 Authenticating user...');
    
    // Register a new user
    const registerResponse = await authApi.apiAuthRegisterPost({
      apiAuthRegisterPostRequest: {
        email: 'user@example.com',
        password: 'SecurePassword123!',
        firstName: 'John',
        lastName: 'Doe'
      }
    });
    
    console.log('✅ User registered:', registerResponse);
    
    // Login
    const loginResponse = await authApi.apiAuthLoginPost({
      apiAuthLoginPostRequest: {
        email: 'user@example.com',
        password: 'SecurePassword123!'
      }
    });
    
    console.log('✅ User logged in:', loginResponse);
    
    // Update configuration with access token
    if (loginResponse.data?.accessToken) {
      config.accessToken = loginResponse.data.accessToken;
    }
    
    return loginResponse;
  } catch (error) {
    console.error('❌ Authentication failed:', error);
    throw error;
  }
}

/**
 * Example: User management
 */
async function manageUsers() {
  try {
    console.log('👥 Managing users...');
    
    // Get all users
    const usersResponse = await usersApi.apiUsersGet({
      page: 1,
      limit: 10
    });
    
    console.log('✅ Users retrieved:', usersResponse);
    
    // Create a new user
    const newUserResponse = await usersApi.apiUsersPost({
      apiUsersPostRequest: {
        email: 'newuser@example.com',
        password: 'AnotherSecurePassword123!',
        firstName: 'Jane',
        lastName: 'Smith'
      }
    });
    
    console.log('✅ New user created:', newUserResponse);
    
    // Get current user profile
    const currentUserResponse = await usersApi.apiUsersMeGet();
    console.log('✅ Current user profile:', currentUserResponse);
    
    return { users: usersResponse, newUser: newUserResponse, currentUser: currentUserResponse };
  } catch (error) {
    console.error('❌ User management failed:', error);
    throw error;
  }
}

/**
 * Example: Tenant management
 */
async function manageTenants() {
  try {
    console.log('🏢 Managing tenants...');
    
    // Get all tenants
    const tenantsResponse = await tenantsApi.apiTenantsGet();
    console.log('✅ Tenants retrieved:', tenantsResponse);
    
    // Create a new tenant
    const newTenantResponse = await tenantsApi.apiTenantsPost({
      apiTenantsPostRequest: {
        name: 'Example Corp',
        slug: 'example-corp',
        description: 'Example corporation for testing',
        settings: {
          theme: 'default',
          timezone: 'UTC'
        }
      }
    });
    
    console.log('✅ New tenant created:', newTenantResponse);
    
    return { tenants: tenantsResponse, newTenant: newTenantResponse };
  } catch (error) {
    console.error('❌ Tenant management failed:', error);
    throw error;
  }
}

/**
 * Example: Role management
 */
async function manageRoles() {
  try {
    console.log('🎭 Managing roles...');
    
    // Get all roles
    const rolesResponse = await rolesApi.apiRolesGet();
    console.log('✅ Roles retrieved:', rolesResponse);
    
    // Create a new role
    const newRoleResponse = await rolesApi.apiRolesPost({
      apiRolesPostRequest: {
        name: 'content-editor',
        description: 'Can edit content but not manage users',
        permissions: ['content:read', 'content:write']
      }
    });
    
    console.log('✅ New role created:', newRoleResponse);
    
    return { roles: rolesResponse, newRole: newRoleResponse };
  } catch (error) {
    console.error('❌ Role management failed:', error);
    throw error;
  }
}

/**
 * Example: Notifications
 */
async function manageNotifications() {
  try {
    console.log('🔔 Managing notifications...');
    
    // Get notifications
    const notificationsResponse = await notificationsApi.apiNotificationsGet({
      page: 1,
      limit: 10
    });
    
    console.log('✅ Notifications retrieved:', notificationsResponse);
    
    // Create a notification
    const newNotificationResponse = await notificationsApi.apiNotificationsPost({
      apiNotificationsPostRequest: {
        title: 'Welcome!',
        message: 'Welcome to HonoBP!',
        type: 'info',
        priority: 'normal'
      }
    });
    
    console.log('✅ New notification created:', newNotificationResponse);
    
    // Get unread count
    const unreadCountResponse = await notificationsApi.apiNotificationsUnreadCountGet();
    console.log('✅ Unread count:', unreadCountResponse);
    
    return { 
      notifications: notificationsResponse, 
      newNotification: newNotificationResponse,
      unreadCount: unreadCountResponse 
    };
  } catch (error) {
    console.error('❌ Notification management failed:', error);
    throw error;
  }
}

/**
 * Example: Error handling with custom configuration
 */
async function handleErrors() {
  try {
    console.log('🚨 Testing error handling...');
    
    // Create a client with invalid configuration
    const invalidConfig = new Configuration({
      basePath: 'http://localhost:3000',
      accessToken: 'invalid-token',
    });
    
    const invalidAuthApi = new AuthenticationApi(invalidConfig);
    
    // This should fail with 401 Unauthorized
    await invalidAuthApi.apiAuthLogoutPost();
    
  } catch (error) {
    console.log('✅ Error handled correctly:', {
      status: error.response?.status,
      message: error.message,
      body: error.response?.data
    });
  }
}

/**
 * Example: Advanced configuration with custom fetch
 */
function createAdvancedClient() {
  const advancedConfig = new Configuration({
    basePath: 'http://localhost:3000',
    middleware: [
      {
        pre: async (context) => {
          console.log(`🚀 Making request to: ${context.url}`);
          
          // Add custom headers
          context.init.headers = {
            ...context.init.headers,
            'X-Client-Version': '1.0.0',
            'X-Request-ID': Math.random().toString(36).substring(7)
          };
          
          return context;
        },
        post: async (context) => {
          console.log(`✅ Response received: ${context.response.status}`);
          return context.response;
        }
      }
    ],
    // Custom fetch implementation
    fetchApi: async (url, init) => {
      console.log(`📡 Custom fetch: ${url}`);
      return fetch(url, init);
    }
  });
  
  return new AuthenticationApi(advancedConfig);
}

/**
 * Main execution function
 */
async function main() {
  try {
    console.log('🚀 Starting HonoBP API Client Example\n');
    
    // 1. Authentication
    await authenticateUser();
    console.log('\n');
    
    // 2. User management
    await manageUsers();
    console.log('\n');
    
    // 3. Tenant management
    await manageTenants();
    console.log('\n');
    
    // 4. Role management
    await manageRoles();
    console.log('\n');
    
    // 5. Notifications
    await manageNotifications();
    console.log('\n');
    
    // 6. Error handling
    await handleErrors();
    console.log('\n');
    
    // 7. Advanced configuration
    const advancedClient = createAdvancedClient();
    console.log('✅ Advanced client created with custom middleware');
    
    console.log('\n🎉 All examples completed successfully!');
    
  } catch (error) {
    console.error('❌ Example execution failed:', error);
    process.exit(1);
  }
}

// Export for use in other modules
export {
  authenticateUser,
  manageUsers,
  manageTenants,
  manageRoles,
  manageNotifications,
  handleErrors,
  createAdvancedClient
};

// Run if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
} 