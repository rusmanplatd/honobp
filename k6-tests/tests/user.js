import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Counter } from 'k6/metrics';
import { config } from '../utils/config.js';
import { generateTestData } from '../utils/test-data.js';
import { getAuthenticatedHeaders } from '../utils/auth-helper.js';
import { apiResponseTime, endpointCoverage } from '../main.js';

// Custom metrics for user operations
const userErrors = new Counter('user_errors');
const userSuccess = new Counter('user_success');
const userOperationDuration = new Rate('user_operation_duration');

// User management tests
export function userTests(authData, scenario = 'default') {
  group('User Management Tests', () => {
    
    // Get current user test
    group('Get Current User', () => {
      const meUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.ME);
      const headers = getAuthenticatedHeaders(authData?.defaultUser?.email);
      
      const response = http.get(meUrl, {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });

      apiResponseTime.add(response.timings.duration);
      endpointCoverage.add(1, { endpoint: 'users_me' });

      const success = check(response, {
        'get current user status is 200': (r) => r.status === 200,
        'get current user has data': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.success && data.data && data.data.user;
          } catch (e) {
            return false;
          }
        },
        'get current user response time < 2s': (r) => r.timings.duration < 2000
      });

      if (success) {
        try {
          const userData = JSON.parse(response.body);
          config.log('info', 'Current user retrieved successfully', {
            userId: userData.data.user.id,
            email: userData.data.user.email
          });
        } catch (e) {
          config.log('info', 'Current user retrieved successfully but parsing failed');
        }
      } else {
        config.log('error', 'Get current user failed', {
          status: response.status,
          body: response.body
        });
      }
    });

    // Get all users test
    group('Get All Users', () => {
      const usersUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.BASE);
      const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
      
      // Test with pagination
      const queryParams = '?page=1&limit=10&sortBy=createdAt&sortOrder=desc';
      const response = http.get(usersUrl + queryParams, {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });

      apiResponseTime.add(response.timings.duration);
      endpointCoverage.add(1, { endpoint: 'users_list' });

      const success = check(response, {
        'get all users status is 200': (r) => r.status === 200,
        'get all users has data': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.success && data.data && Array.isArray(data.data.users);
          } catch (e) {
            return false;
          }
        },
        'get all users has pagination': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.data.pagination && typeof data.data.pagination.total === 'number';
          } catch (e) {
            return false;
          }
        }
      });

      if (success) {
        try {
          const usersData = JSON.parse(response.body);
          config.log('info', 'Users list retrieved successfully', {
            count: usersData.data.users.length,
            total: usersData.data.pagination.total,
            page: usersData.data.pagination.page
          });
        } catch (e) {
          config.log('info', 'Users list retrieved successfully but parsing failed');
        }
      } else {
        config.log('error', 'Get all users failed', {
          status: response.status,
          body: response.body
        });
      }
    });

    // Create user test
    group('Create User', () => {
      const usersUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.BASE);
      const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
      
      const newUser = generateTestData.user('create');
      const payload = {
        name: newUser.name,
        email: newUser.email,
        password: newUser.password,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        phone: newUser.phone
      };

      const response = http.post(usersUrl, JSON.stringify(payload), {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });

      apiResponseTime.add(response.timings.duration);
      endpointCoverage.add(1, { endpoint: 'users_create' });

      const success = check(response, {
        'create user status is 201': (r) => r.status === 201,
        'create user has data': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.success && data.data && data.data.user;
          } catch (e) {
            return false;
          }
        },
        'create user email matches': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.data.user.email === newUser.email;
          } catch (e) {
            return false;
          }
        }
      });

      if (success) {
        try {
          const userData = JSON.parse(response.body);
          config.log('info', 'User created successfully', {
            userId: userData.data.user.id,
            email: userData.data.user.email
          });
          
          // Store created user ID for later tests
          if (!global.createdUserIds) global.createdUserIds = [];
          global.createdUserIds.push(userData.data.user.id);
          
        } catch (e) {
          config.log('info', 'User created successfully but parsing failed');
        }
      } else {
        config.log('error', 'Create user failed', {
          status: response.status,
          body: response.body
        });
      }
    });

    // Get user by ID test
    if (global.createdUserIds && global.createdUserIds.length > 0) {
      group('Get User by ID', () => {
        const userId = global.createdUserIds[0];
        const userUrl = config.getEndpointUrl(config.replacePathParams(config.ENDPOINTS.USERS.BY_ID, { id: userId }));
        const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
        
        const response = http.get(userUrl, {
          headers,
          timeout: config.TEST_CONFIG.TIMEOUT
        });

        apiResponseTime.add(response.timings.duration);
        endpointCoverage.add(1, { endpoint: 'users_get_by_id' });

        const success = check(response, {
          'get user by ID status is 200': (r) => r.status === 200,
          'get user by ID has data': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.success && data.data && data.data.user;
            } catch (e) {
              return false;
            }
          },
          'get user by ID matches requested ID': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.data.user.id === userId;
            } catch (e) {
              return false;
            }
          }
        });

        if (success) {
          config.log('info', `User retrieved by ID successfully: ${userId}`);
        } else {
          config.log('error', `Get user by ID failed: ${userId}`, {
            status: response.status,
            body: response.body
          });
        }
      });
    }

    // Update user test
    if (global.createdUserIds && global.createdUserIds.length > 0) {
      group('Update User', () => {
        const userId = global.createdUserIds[0];
        const userUrl = config.getEndpointUrl(config.replacePathParams(config.ENDPOINTS.USERS.BY_ID, { id: userId }));
        const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
        
        const updateData = {
          name: `Updated User ${Date.now()}`,
          firstName: 'Updated',
          lastName: 'User'
        };

        const response = http.put(userUrl, JSON.stringify(updateData), {
          headers,
          timeout: config.TEST_CONFIG.TIMEOUT
        });

        apiResponseTime.add(response.timings.duration);
        endpointCoverage.add(1, { endpoint: 'users_update' });

        const success = check(response, {
          'update user status is 200': (r) => r.status === 200,
          'update user has data': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.success && data.data && data.data.user;
            } catch (e) {
              return false;
            }
          },
          'update user name changed': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.data.user.name === updateData.name;
            } catch (e) {
              return false;
            }
          }
        });

        if (success) {
          config.log('info', `User updated successfully: ${userId}`);
        } else {
          config.log('error', `Update user failed: ${userId}`, {
            status: response.status,
            body: response.body
          });
        }
      });
    }

    // Bulk create users test (for load/volume scenarios)
    if (scenario === 'volume' || scenario === 'load') {
      group('Bulk Create Users', () => {
        const bulkUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.BULK);
        const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
        
        const userCount = scenario === 'volume' ? 10 : 5;
        const bulkUsers = generateTestData.bulkUsers(userCount);
        
        const payload = {
          users: bulkUsers.map(user => ({
            name: user.name,
            email: user.email,
            password: user.password,
            firstName: user.firstName,
            lastName: user.lastName
          }))
        };

        const response = http.post(bulkUrl, JSON.stringify(payload), {
          headers,
          timeout: config.TEST_CONFIG.TIMEOUT * 2 // Extended timeout for bulk operations
        });

        apiResponseTime.add(response.timings.duration);
        endpointCoverage.add(1, { endpoint: 'users_bulk_create' });

        const success = check(response, {
          'bulk create users status is 200': (r) => r.status === 200,
          'bulk create users has data': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.success;
            } catch (e) {
              return false;
            }
          },
          'bulk create users reasonable time': (r) => r.timings.duration < 10000 // 10 seconds max
        });

        if (success) {
          config.log('info', `Bulk created ${userCount} users successfully`);
        } else {
          config.log('error', `Bulk create users failed`, {
            status: response.status,
            body: response.body
          });
        }
      });
    }

    // User analytics test
    group('User Analytics', () => {
      const analyticsUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.ANALYTICS);
      const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
      
      const response = http.get(analyticsUrl, {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });

      apiResponseTime.add(response.timings.duration);
      endpointCoverage.add(1, { endpoint: 'users_analytics' });

      const success = check(response, {
        'user analytics status is 200': (r) => r.status === 200,
        'user analytics has data': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.success && data.data;
          } catch (e) {
            return false;
          }
        }
      });

      if (success) {
        try {
          const analyticsData = JSON.parse(response.body);
          config.log('info', 'User analytics retrieved successfully', {
            totalUsers: analyticsData.data.totalUsers,
            activeUsers: analyticsData.data.activeUsers
          });
        } catch (e) {
          config.log('info', 'User analytics retrieved successfully but parsing failed');
        }
      } else {
        config.log('error', 'User analytics failed', {
          status: response.status,
          body: response.body
        });
      }
    });

    // User activity test
    group('User Activity', () => {
      const activityUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.ACTIVITY);
      const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
      
      const response = http.get(activityUrl + '?page=1&limit=10', {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });

      apiResponseTime.add(response.timings.duration);
      endpointCoverage.add(1, { endpoint: 'users_activity' });

      const success = check(response, {
        'user activity status is 200': (r) => r.status === 200,
        'user activity has data': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.success && data.data;
          } catch (e) {
            return false;
          }
        }
      });

      if (success) {
        config.log('info', 'User activity retrieved successfully');
      } else {
        config.log('error', 'User activity failed', {
          status: response.status,
          body: response.body
        });
      }
    });

    // Role assignment test (if we have created users)
    if (global.createdUserIds && global.createdUserIds.length > 0) {
      group('Assign Roles to User', () => {
        const userId = global.createdUserIds[0];
        const rolesUrl = config.getEndpointUrl(config.replacePathParams(config.ENDPOINTS.USERS.ROLES, { id: userId }));
        const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
        
        const payload = {
          roleIds: ['user', 'viewer'] // Assuming these roles exist
        };

        const response = http.post(rolesUrl, JSON.stringify(payload), {
          headers,
          timeout: config.TEST_CONFIG.TIMEOUT
        });

        apiResponseTime.add(response.timings.duration);
        endpointCoverage.add(1, { endpoint: 'users_assign_roles' });

        const success = check(response, {
          'assign roles status is 200': (r) => r.status === 200,
          'assign roles has success': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.success;
            } catch (e) {
              return false;
            }
          }
        });

        if (success) {
          config.log('info', `Roles assigned to user successfully: ${userId}`);
        } else {
          config.log('error', `Assign roles failed: ${userId}`, {
            status: response.status,
            body: response.body
          });
        }
      });
    }

    // Permission check test
    if (global.createdUserIds && global.createdUserIds.length > 0) {
      group('Check User Permissions', () => {
        const userId = global.createdUserIds[0];
        const permissionsUrl = config.getEndpointUrl(config.replacePathParams(config.ENDPOINTS.USERS.PERMISSIONS_CHECK, { id: userId }));
        const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
        
        const payload = {
          permissions: ['users:read', 'projects:read']
        };

        const response = http.post(permissionsUrl, JSON.stringify(payload), {
          headers,
          timeout: config.TEST_CONFIG.TIMEOUT
        });

        apiResponseTime.add(response.timings.duration);
        endpointCoverage.add(1, { endpoint: 'users_check_permissions' });

        const success = check(response, {
          'check permissions status is 200': (r) => r.status === 200,
          'check permissions has data': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.success && data.data;
            } catch (e) {
              return false;
            }
          }
        });

        if (success) {
          config.log('info', `User permissions checked successfully: ${userId}`);
        } else {
          config.log('error', `Check permissions failed: ${userId}`, {
            status: response.status,
            body: response.body
          });
        }
      });
    }

    // Search users test
    group('Search Users', () => {
      const usersUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.BASE);
      const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
      
      const searchQuery = '?q=test&page=1&limit=5';
      const response = http.get(usersUrl + searchQuery, {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });

      apiResponseTime.add(response.timings.duration);
      endpointCoverage.add(1, { endpoint: 'users_search' });

      const success = check(response, {
        'search users status is 200': (r) => r.status === 200,
        'search users has data': (r) => {
          try {
            const data = JSON.parse(r.body);
            return data.success && data.data && Array.isArray(data.data.users);
          } catch (e) {
            return false;
          }
        }
      });

      if (success) {
        try {
          const searchData = JSON.parse(response.body);
          config.log('info', 'User search completed successfully', {
            resultsCount: searchData.data.users.length,
            query: 'test'
          });
        } catch (e) {
          config.log('info', 'User search completed successfully but parsing failed');
        }
      } else {
        config.log('error', 'User search failed', {
          status: response.status,
          body: response.body
        });
      }
    });

    // Delete user test (cleanup)
    if (global.createdUserIds && global.createdUserIds.length > 0 && scenario !== 'soak') {
      group('Delete User', () => {
        const userId = global.createdUserIds.pop(); // Remove from array as we delete
        const userUrl = config.getEndpointUrl(config.replacePathParams(config.ENDPOINTS.USERS.BY_ID, { id: userId }));
        const headers = getAuthenticatedHeaders(authData?.adminUser?.email || authData?.defaultUser?.email);
        
        const response = http.del(userUrl, null, {
          headers,
          timeout: config.TEST_CONFIG.TIMEOUT
        });

        apiResponseTime.add(response.timings.duration);
        endpointCoverage.add(1, { endpoint: 'users_delete' });

        const success = check(response, {
          'delete user status is 200': (r) => r.status === 200,
          'delete user has success': (r) => {
            try {
              const data = JSON.parse(r.body);
              return data.success;
            } catch (e) {
              return false;
            }
          }
        });

        if (success) {
          config.log('info', `User deleted successfully: ${userId}`);
        } else {
          config.log('error', `Delete user failed: ${userId}`, {
            status: response.status,
            body: response.body
          });
        }
      });
    }

    // Add think time between test groups
    sleep(config.getRandomThinkTime());
  });
}

// User test scenarios for different test types
export const userScenarios = {
  smoke: (authData) => {
    group('Smoke - Basic User Operations', () => {
      // Just test basic user operations
      const meUrl = config.getEndpointUrl(config.ENDPOINTS.USERS.ME);
      const headers = getAuthenticatedHeaders(authData?.defaultUser?.email);
      
      const response = http.get(meUrl, {
        headers,
        timeout: config.TEST_CONFIG.TIMEOUT
      });
      
      const success = check(response, {
        'smoke user test - me endpoint works': (r) => r.status === 200
      });
      
      if (success) {
        config.log('info', 'Smoke user test passed');
      } else {
        config.log('error', 'Smoke user test failed');
      }
    });
  },

  performance: (authData) => {
    group('Performance - User Operations', () => {
      userTests(authData, 'performance');
    });
  },

  volume: (authData) => {
    group('Volume - User Operations', () => {
      userTests(authData, 'volume');
    });
  },

  coverage: (authData) => {
    group('Coverage - All User Endpoints', () => {
      userTests(authData, 'coverage');
    });
  },

  soak: (authData) => {
    group('Soak - User Operations', () => {
      userTests(authData, 'soak');
    });
  }
};

// Export default for backward compatibility
export default userTests; 