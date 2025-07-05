import http from 'k6/http';
import { check, group } from 'k6';
import { Rate, Counter } from 'k6/metrics';

// Custom metrics
const tenantErrors = new Rate('tenant_errors');
const tenantSuccess = new Counter('tenant_success');
const tenantOperations = new Counter('tenant_operations');

/**
 * Tenant management tests for k6
 */
export class TenantTests {
  constructor(config, authHelper) {
    this.config = config;
    this.authHelper = authHelper;
  }

  /**
   * Test getting all tenants
   */
  getAllTenants(token, params = {}) {
    const url = this.config.getApiUrl('/tenants');

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.get(url, requestParams);

    const success = check(response, {
      'get all tenants - status is 200': (r) => r.status === 200,
      'get all tenants - has data': (r) => r.json('data') !== undefined,
      'get all tenants - data is array': (r) => Array.isArray(r.json('data')),
      'get all tenants - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
      this.config.log('error', 'Get all tenants failed', {
        status: response.status,
        body: response.body,
      });
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test getting tenant by ID
   */
  getTenantById(tenantId, token, params = {}) {
    const url = this.config.getApiUrl(`/tenants/${tenantId}`);

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.get(url, requestParams);

    const success = check(response, {
      'get tenant by id - status is 200': (r) => r.status === 200,
      'get tenant by id - has data': (r) => r.json('data') !== undefined,
      'get tenant by id - has correct id': (r) => r.json('data.id') === tenantId,
      'get tenant by id - response time < 500ms': (r) => r.timings.duration < 500,
    });

    if (!success) {
      tenantErrors.add(1);
      this.config.log('error', 'Get tenant by ID failed', {
        tenantId: tenantId,
        status: response.status,
        body: response.body,
      });
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test creating a tenant
   */
  createTenant(tenantData, token, params = {}) {
    const url = this.config.getApiUrl('/tenants');
    const payload = {
      name: tenantData.name,
      description: tenantData.description,
      domain: tenantData.domain,
      settings: tenantData.settings || {},
    };

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.post(url, JSON.stringify(payload), requestParams);

    const success = check(response, {
      'create tenant - status is 201': (r) => r.status === 201,
      'create tenant - has data': (r) => r.json('data') !== undefined,
      'create tenant - has id': (r) => r.json('data.id') !== undefined,
      'create tenant - has correct name': (r) => r.json('data.name') === tenantData.name,
      'create tenant - response time < 2s': (r) => r.timings.duration < 2000,
    });

    if (!success) {
      tenantErrors.add(1);
      this.config.log('error', 'Create tenant failed', {
        name: tenantData.name,
        status: response.status,
        body: response.body,
      });
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test updating a tenant
   */
  updateTenant(tenantId, updateData, token, params = {}) {
    const url = this.config.getApiUrl(`/tenants/${tenantId}`);
    const payload = updateData;

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.put(url, JSON.stringify(payload), requestParams);

    const success = check(response, {
      'update tenant - status is 200': (r) => r.status === 200,
      'update tenant - has data': (r) => r.json('data') !== undefined,
      'update tenant - has correct id': (r) => r.json('data.id') === tenantId,
      'update tenant - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
      this.config.log('error', 'Update tenant failed', {
        tenantId: tenantId,
        status: response.status,
        body: response.body,
      });
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test deleting a tenant
   */
  deleteTenant(tenantId, token, params = {}) {
    const url = this.config.getApiUrl(`/tenants/${tenantId}`);

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.del(url, null, requestParams);

    const success = check(response, {
      'delete tenant - status is 200': (r) => r.status === 200,
      'delete tenant - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
      this.config.log('error', 'Delete tenant failed', {
        tenantId: tenantId,
        status: response.status,
        body: response.body,
      });
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test tenant analytics
   */
  getTenantAnalytics(tenantId, token, params = {}) {
    const url = this.config.getApiUrl(`/tenants/${tenantId}/analytics`);

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.get(url, requestParams);

    const success = check(response, {
      'get tenant analytics - status is 200': (r) => r.status === 200,
      'get tenant analytics - has data': (r) => r.json('data') !== undefined,
      'get tenant analytics - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test tenant users
   */
  getTenantUsers(tenantId, token, params = {}) {
    const url = this.config.getApiUrl(`/tenants/${tenantId}/users`);

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.get(url, requestParams);

    const success = check(response, {
      'get tenant users - status is 200': (r) => r.status === 200,
      'get tenant users - has data': (r) => r.json('data') !== undefined,
      'get tenant users - data is array': (r) => Array.isArray(r.json('data')),
      'get tenant users - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test adding user to tenant
   */
  addUserToTenant(tenantId, userId, token, params = {}) {
    const url = this.config.getApiUrl(`/tenants/${tenantId}/users`);
    const payload = {
      userId: userId,
      role: 'member',
    };

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.post(url, JSON.stringify(payload), requestParams);

    const success = check(response, {
      'add user to tenant - status is 200': (r) => r.status === 200,
      'add user to tenant - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test tenant features
   */
  getTenantFeatures(tenantId, token, params = {}) {
    const url = this.config.getApiUrl(`/tenant-features`);

    const requestParams = {
      headers: this.config.getCommonHeaders(token, tenantId),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.get(url, requestParams);

    const success = check(response, {
      'get tenant features - status is 200': (r) => r.status === 200,
      'get tenant features - has data': (r) => r.json('data') !== undefined,
      'get tenant features - response time < 500ms': (r) => r.timings.duration < 500,
    });

    if (!success) {
      tenantErrors.add(1);
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Test setting tenant feature flag
   */
  setTenantFeature(feature, enabled, token, params = {}) {
    const url = this.config.getApiUrl('/tenant-features');
    const payload = {
      feature: feature,
      enabled: enabled,
    };

    const requestParams = {
      headers: this.config.getCommonHeaders(token),
      ...this.config.getRequestParams(),
      ...params,
    };

    tenantOperations.add(1);
    const response = http.post(url, JSON.stringify(payload), requestParams);

    const success = check(response, {
      'set tenant feature - status is 200': (r) => r.status === 200,
      'set tenant feature - response time < 1s': (r) => r.timings.duration < 1000,
    });

    if (!success) {
      tenantErrors.add(1);
    } else {
      tenantSuccess.add(1);
    }

    return response;
  }

  /**
   * Run tenant management scenario
   */
  runTenantScenario(data, params) {
    group('Tenant Management Scenario', () => {
      // Get all tenants
      this.getAllTenants(data.testData.tokens.admin, params);
      
      // Get current tenant
      this.getTenantById(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Get tenant analytics
      this.getTenantAnalytics(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Get tenant users
      this.getTenantUsers(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Get tenant features
      this.getTenantFeatures(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Test feature flags
      this.setTenantFeature('notifications', true, data.testData.tokens.admin, params);
    });
  }

  /**
   * Run tenant CRUD operations
   */
  runTenantCrudOperations(data, params) {
    group('Tenant CRUD Operations', () => {
      // Create a new tenant
      const newTenant = this.config.generateTestData('tenant', {
        name: 'CRUD Test Tenant',
        description: 'Test tenant for CRUD operations',
        domain: `crud-${Date.now()}.test.com`,
        settings: {
          maxUsers: 100,
          features: ['auth', 'users'],
        },
      });

      const createResponse = this.createTenant(newTenant, data.testData.tokens.admin, params);
      
      if (createResponse.status === 201) {
        const createdTenant = createResponse.json('data');
        
        // Read the created tenant
        this.getTenantById(createdTenant.id, data.testData.tokens.admin, params);
        
        // Update the tenant
        const updateData = {
          name: 'Updated CRUD Tenant',
          description: 'Updated description',
          settings: {
            maxUsers: 200,
            features: ['auth', 'users', 'projects'],
          },
        };
        this.updateTenant(createdTenant.id, updateData, data.testData.tokens.admin, params);
        
        // Get tenant analytics
        this.getTenantAnalytics(createdTenant.id, data.testData.tokens.admin, params);
        
        // Get tenant users
        this.getTenantUsers(createdTenant.id, data.testData.tokens.admin, params);
        
        // Delete the tenant
        this.deleteTenant(createdTenant.id, data.testData.tokens.admin, params);
      }
    });
  }

  /**
   * Run all tenant tests
   */
  runAllTenantTests(data, params) {
    group('All Tenant Tests', () => {
      // Basic tenant operations
      this.getAllTenants(data.testData.tokens.admin, params);
      this.getTenantById(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Tenant analytics and users
      this.getTenantAnalytics(data.testData.tenantId, data.testData.tokens.admin, params);
      this.getTenantUsers(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Tenant features
      this.getTenantFeatures(data.testData.tenantId, data.testData.tokens.admin, params);
      this.setTenantFeature('test-feature', true, data.testData.tokens.admin, params);
      this.setTenantFeature('test-feature', false, data.testData.tokens.admin, params);
      
      // CRUD operations
      this.runTenantCrudOperations(data, params);
      
      // Tenant scenarios
      this.runTenantScenario(data, params);
    });
  }

  /**
   * Test tenant isolation
   */
  testTenantIsolation(data, params) {
    group('Tenant Isolation Tests', () => {
      // Test that users can only access their tenant's data
      const wrongTenantHeaders = this.config.getCommonHeaders(
        data.testData.tokens.user, 
        'wrong-tenant-id'
      );
      
      const isolationParams = {
        headers: wrongTenantHeaders,
        ...params,
      };
      
      const response = http.get(this.config.getApiUrl('/users'), isolationParams);
      
      check(response, {
        'tenant isolation - access denied': (r) => r.status === 403 || r.status === 404,
      });
    });
  }

  /**
   * Test tenant error scenarios
   */
  testTenantErrorScenarios(data, params) {
    group('Tenant Error Scenarios', () => {
      // Test accessing non-existent tenant
      const nonExistentResponse = this.getTenantById('non-existent-id', data.testData.tokens.admin, params);
      check(nonExistentResponse, {
        'non-existent tenant - status is 404': (r) => r.status === 404,
      });
      
      // Test creating tenant with invalid data
      const invalidTenant = {
        name: '',
        description: '',
        domain: 'invalid-domain',
      };
      const invalidCreateResponse = this.createTenant(invalidTenant, data.testData.tokens.admin, params);
      check(invalidCreateResponse, {
        'invalid tenant data - status is 400': (r) => r.status === 400,
      });
      
      // Test unauthorized access
      const unauthorizedResponse = this.getAllTenants('invalid-token', params);
      check(unauthorizedResponse, {
        'unauthorized tenant access - status is 401': (r) => r.status === 401,
      });
    });
  }

  /**
   * Test tenant performance
   */
  testTenantPerformance(data, params) {
    group('Tenant Performance Tests', () => {
      // Test concurrent tenant operations
      for (let i = 0; i < 5; i++) {
        this.getAllTenants(data.testData.tokens.admin, params);
        this.getTenantById(data.testData.tenantId, data.testData.tokens.admin, params);
      }
      
      // Test tenant analytics performance
      this.getTenantAnalytics(data.testData.tenantId, data.testData.tokens.admin, params);
      
      // Test tenant users performance
      this.getTenantUsers(data.testData.tenantId, data.testData.tokens.admin, params);
    });
  }
} 