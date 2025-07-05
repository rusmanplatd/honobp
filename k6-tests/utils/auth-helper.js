import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { config, endpoints, getApiUrl, getBasicHeaders, getAuthHeaders, log, validateResponse } from './config.js';
import { generateUser } from './test-data.js';

/**
 * Authentication helper functions for k6 tests
 */

// Store for authentication tokens
let authTokens = {
  testUser: null,
  adminUser: null,
  refreshToken: null
};

// Store for test data
let testData = {
  users: [],
  tenants: [],
  projects: [],
  services: [],
  roles: [],
  permissions: []
};

/**
 * Authentication helper class
 */
class AuthHelper {
  constructor() {
    this.tokens = new Map();
    this.users = new Map();
    this.refreshTokens = new Map();
  }

  // Register a new test user
  registerUser(userData = null) {
    const user = userData || generateUser();
    
    const registerUrl = getApiUrl(endpoints.auth.register);
    const payload = {
      name: user.name,
      email: user.email,
      password: user.password
    };

    const response = http.post(registerUrl, JSON.stringify(payload), {
      headers: getBasicHeaders(),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'user registration successful': (r) => r.status === 200 || r.status === 201,
      'response has user data': (r) => {
        try {
          const data = JSON.parse(r.body);
          return data.success === true && data.user;
        } catch (e) {
          return false;
        }
      }
    });

    if (isSuccess) {
      const responseData = JSON.parse(response.body);
      const registeredUser = {
        ...user,
        id: responseData.user?.id || responseData.data?.user?.id,
        token: responseData.accessToken || responseData.data?.token || responseData.token
      };
      
      this.users.set(user.email, registeredUser);
      if (registeredUser.token) {
        this.tokens.set(user.email, registeredUser.token);
      }
      
      log('info', `User registered successfully: ${user.email}`);
      return registeredUser;
    } else {
      log('error', `User registration failed: ${user.email}`, {
        status: response.status,
        body: response.body
      });
      return null;
    }
  }

  // Login user
  login(email, password, rememberDevice = false) {
    const loginUrl = getApiUrl(endpoints.auth.login);
    const payload = {
      email,
      password,
      rememberDevice
    };

    const response = http.post(loginUrl, JSON.stringify(payload), {
      headers: getBasicHeaders(),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'login successful': (r) => r.status === 200,
      'response has access token': (r) => {
        try {
          const data = JSON.parse(r.body);
          return data.accessToken || data.data?.token || data.token;
        } catch (e) {
          return false;
        }
      }
    });

    if (isSuccess) {
      const responseData = JSON.parse(response.body);
      const token = responseData.accessToken || responseData.data?.token || responseData.token;
      const refreshToken = responseData.refreshToken || responseData.data?.refreshToken;
      
      this.tokens.set(email, token);
      if (refreshToken) {
        this.refreshTokens.set(email, refreshToken);
      }
      
      log('info', `User logged in successfully: ${email}`);
      return {
        success: true,
        token,
        refreshToken,
        user: responseData.user || responseData.data?.user,
        requireMFA: responseData.requireMFA || false,
        mfaToken: responseData.mfaToken,
        mfaMethods: responseData.mfaMethods || []
      };
    } else {
      log('error', `Login failed for user: ${email}`, {
        status: response.status,
        body: response.body
      });
      return { success: false, error: response.body };
    }
  }

  // Refresh token
  refreshToken(email) {
    const refreshToken = this.refreshTokens.get(email);
    if (!refreshToken) {
      log('error', `No refresh token found for user: ${email}`);
      return { success: false, error: 'No refresh token' };
    }

    const refreshUrl = getApiUrl(endpoints.auth.refresh);
    const payload = { refreshToken };

    const response = http.post(refreshUrl, JSON.stringify(payload), {
      headers: getBasicHeaders(),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'token refresh successful': (r) => r.status === 200,
      'response has new token': (r) => {
        try {
          const data = JSON.parse(r.body);
          return data.data?.token || data.accessToken;
        } catch (e) {
          return false;
        }
      }
    });

    if (isSuccess) {
      const responseData = JSON.parse(response.body);
      const newToken = responseData.data?.token || responseData.accessToken;
      const newRefreshToken = responseData.data?.refreshToken || responseData.refreshToken;
      
      this.tokens.set(email, newToken);
      if (newRefreshToken) {
        this.refreshTokens.set(email, newRefreshToken);
      }
      
      log('info', `Token refreshed successfully for user: ${email}`);
      return { success: true, token: newToken, refreshToken: newRefreshToken };
    } else {
      log('error', `Token refresh failed for user: ${email}`, {
        status: response.status,
        body: response.body
      });
      return { success: false, error: response.body };
    }
  }

  // Logout user
  logout(email) {
    const token = this.tokens.get(email);
    if (!token) {
      log('warn', `No token found for user logout: ${email}`);
      return { success: false, error: 'No token found' };
    }

    const logoutUrl = getApiUrl(endpoints.auth.logout);
    const response = http.post(logoutUrl, '', {
      headers: getAuthHeaders(token),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'logout successful': (r) => r.status === 200,
    });

    if (isSuccess) {
      this.tokens.delete(email);
      this.refreshTokens.delete(email);
      log('info', `User logged out successfully: ${email}`);
      return { success: true };
    } else {
      log('error', `Logout failed for user: ${email}`, {
        status: response.status,
        body: response.body
      });
      return { success: false, error: response.body };
    }
  }

  // Get user token
  getToken(email) {
    return this.tokens.get(email);
  }

  // Get user data
  getUser(email) {
    return this.users.get(email);
  }

  // Get authenticated headers for a user
  getAuthHeaders(email) {
    const token = this.getToken(email);
    return getAuthHeaders(token);
  }

  // Verify token is still valid
  async verifyToken(email) {
    const token = this.getToken(email);
    if (!token) {
      return false;
    }

    const meUrl = getApiUrl(endpoints.users.me);
    const response = http.get(meUrl, {
      headers: getAuthHeaders(token),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isValid = check(response, {
      'token is valid': (r) => r.status === 200
    });

    if (!isValid && response.status === 401) {
      // Token expired, try to refresh
      const refreshResult = this.refreshToken(email);
      return refreshResult.success;
    }

    return isValid;
  }

  // Setup default test users
  setupTestUsers() {
    const users = [];
    
    // Setup default test user
    const defaultUser = {
      name: config.auth.testUser.name,
      email: config.auth.testUser.email,
      password: config.auth.testUser.password
    };
    
    const registeredUser = this.registerUser(defaultUser);
    if (registeredUser) {
      users.push(registeredUser);
    }

    // Setup admin user if different from default
    if (config.auth.adminUser.email !== config.auth.testUser.email) {
      const adminUser = {
        name: config.auth.adminUser.name,
        email: config.auth.adminUser.email,
        password: config.auth.adminUser.password
      };
      
      const registeredAdmin = this.registerUser(adminUser);
      if (registeredAdmin) {
        users.push(registeredAdmin);
      }
    }

    // Setup additional test users for load testing
    for (let i = 1; i <= 5; i++) {
      const testUser = generateUser();
      testUser.name = `Test User ${i}`;
      testUser.email = `testuser${i}@example.com`;
      const registeredTestUser = this.registerUser(testUser);
      if (registeredTestUser) {
        users.push(registeredTestUser);
      }
    }

    return users;
  }

  // Clean up test users
  cleanupTestUsers() {
    const emails = Array.from(this.users.keys());
    
    for (const email of emails) {
      // Try to logout first
      this.logout(email);
      
      // If API supports user deletion, delete the user
      // This would need to be implemented based on your API
      // For now, we'll just clear our local storage
      this.users.delete(email);
      this.tokens.delete(email);
      this.refreshTokens.delete(email);
    }
    
    log('info', `Cleaned up ${emails.length} test users`);
  }

  // Get all registered users
  getAllUsers() {
    return Array.from(this.users.values());
  }

  // Get random authenticated user
  getRandomUser() {
    const users = this.getAllUsers();
    if (users.length === 0) {
      return null;
    }
    return users[Math.floor(Math.random() * users.length)];
  }

  // Perform full authentication flow
  performAuthFlow(email = null, password = null) {
    const user = email && password ? { email, password } : this.getRandomUser();
    
    if (!user) {
      log('error', 'No user available for auth flow');
      return { success: false, error: 'No user available' };
    }

    // Try to login
    const loginResult = this.login(user.email, user.password);
    
    if (loginResult.success) {
      // Verify token works
      const tokenValid = this.verifyToken(user.email);
      if (tokenValid) {
        return { success: true, user, token: loginResult.token };
      }
    }

    return { success: false, error: 'Authentication flow failed' };
  }

  // Get session analytics
  getSessionAnalytics(email) {
    const token = this.getToken(email);
    if (!token) {
      return { success: false, error: 'No token found' };
    }

    const analyticsUrl = getApiUrl(endpoints.auth.sessionsAnalytics);
    const response = http.get(analyticsUrl, {
      headers: getAuthHeaders(token),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'session analytics retrieved': (r) => r.status === 200
    });

    if (isSuccess) {
      return { success: true, data: JSON.parse(response.body) };
    } else {
      return { success: false, error: response.body };
    }
  }

  // Get active sessions
  getActiveSessions(email) {
    const token = this.getToken(email);
    if (!token) {
      return { success: false, error: 'No token found' };
    }

    const sessionsUrl = getApiUrl(endpoints.auth.sessionsActive);
    const response = http.get(sessionsUrl, {
      headers: getAuthHeaders(token),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'active sessions retrieved': (r) => r.status === 200
    });

    if (isSuccess) {
      return { success: true, data: JSON.parse(response.body) };
    } else {
      return { success: false, error: response.body };
    }
  }

  // Terminate all other sessions
  terminateOtherSessions(email) {
    const token = this.getToken(email);
    if (!token) {
      return { success: false, error: 'No token found' };
    }

    const terminateUrl = getApiUrl(endpoints.auth.sessionsTerminateOthers);
    const response = http.del(terminateUrl, null, {
      headers: getAuthHeaders(token),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'other sessions terminated': (r) => r.status === 200
    });

    if (isSuccess) {
      return { success: true, data: JSON.parse(response.body) };
    } else {
      return { success: false, error: response.body };
    }
  }

  // Check for suspicious activity
  checkSuspiciousActivity(email) {
    const token = this.getToken(email);
    if (!token) {
      return { success: false, error: 'No token found' };
    }

    const suspiciousUrl = getApiUrl(endpoints.auth.sessionsSuspicious);
    const response = http.get(suspiciousUrl, {
      headers: getAuthHeaders(token),
      timeout: `${config.advanced.requestTimeout}s`
    });

    const isSuccess = check(response, {
      'suspicious activity check completed': (r) => r.status === 200
    });

    if (isSuccess) {
      return { success: true, data: JSON.parse(response.body) };
    } else {
      return { success: false, error: response.body };
    }
  }
}

// Create a singleton instance
const authHelper = new AuthHelper();

/**
 * Register a new user
 */
export function registerUser(userData) {
  const url = getApiUrl(endpoints.auth.register);
  const payload = {
    name: userData.name,
    email: userData.email,
    password: userData.password
  };
  
  log('info', `Registering user: ${userData.email}`);
  
  const response = http.post(url, JSON.stringify(payload), {
    headers: getBasicHeaders()
  });
  
  const success = validateResponse(response, 201, 'User registration');
  
  let data = null;
  try {
    data = response.json();
  } catch (e) {
    log('error', 'Failed to parse registration response JSON', { error: e.message, body: response.body });
  }
  
  if (success && data) {
    log('info', `User registered successfully: ${userData.email}`);
    return {
      success: true,
      user: data.user || data.data?.user,
      token: data.token || data.accessToken || data.data?.token
    };
  } else {
    log('error', `User registration failed: ${userData.email}`, data);
    return { success: false, error: data };
  }
}

/**
 * Login user and get authentication token
 */
export function loginUser(credentials) {
  const url = getApiUrl(endpoints.auth.login);
  const payload = {
    email: credentials.email,
    password: credentials.password,
    rememberDevice: false
  };
  
  log('info', `Logging in user: ${credentials.email}`);
  
  const response = http.post(url, JSON.stringify(payload), {
    headers: getBasicHeaders()
  });
  
  const success = validateResponse(response, 200, 'User login');
  
  let data = null;
  try {
    data = response.json();
  } catch (e) {
    log('error', 'Failed to parse login response JSON', { error: e.message, body: response.body });
  }
  
  if (success && data) {
    // Handle MFA requirement
    if (data.requireMFA) {
      log('info', `MFA required for user: ${credentials.email}`);
      return {
        success: false,
        requireMFA: true,
        mfaToken: data.mfaToken,
        mfaMethods: data.mfaMethods
      };
    }
    
    const token = data.token || data.accessToken || data.data?.token;
    const refreshToken = data.refreshToken || data.data?.refreshToken;
    
    log('info', `User logged in successfully: ${credentials.email}`);
    
    return {
      success: true,
      user: data.user || data.data?.user,
      token: token,
      refreshToken: refreshToken
    };
  } else {
    log('error', `User login failed: ${credentials.email}`, data);
    return { success: false, error: data };
  }
}

/**
 * Refresh authentication token
 */
export function refreshAuthToken(refreshToken) {
  const url = getApiUrl(endpoints.auth.refresh);
  const payload = {
    refreshToken: refreshToken
  };
  
  log('info', 'Refreshing authentication token');
  
  const response = http.post(url, JSON.stringify(payload), {
    headers: getBasicHeaders()
  });
  
  const success = validateResponse(response, 200, 'Token refresh');
  
  let data = null;
  try {
    data = response.json();
  } catch (e) {
    log('error', 'Failed to parse token refresh response JSON', { error: e.message, body: response.body });
  }
  
  if (success && data) {
    log('info', 'Token refreshed successfully');
    return {
      success: true,
      token: data.token || data.data?.token,
      refreshToken: data.refreshToken || data.data?.refreshToken
    };
  } else {
    log('error', 'Token refresh failed', data);
    return { success: false, error: data };
  }
}

/**
 * Logout user
 */
export function logoutUser(token) {
  const url = getApiUrl(endpoints.auth.logout);
  
  log('info', 'Logging out user');
  
  const response = http.post(url, null, {
    headers: getAuthHeaders(token)
  });
  
  const success = validateResponse(response, 200, 'User logout');
  
  if (success) {
    log('info', 'User logged out successfully');
    return { success: true };
  } else {
    let data = null;
    try {
      data = response.json();
    } catch (e) {
      log('error', 'Failed to parse logout response JSON', { error: e.message, body: response.body });
    }
    log('error', 'User logout failed', data);
    return { success: false, error: data };
  }
}

/**
 * Setup test user authentication
 */
export function setupTestUserAuth() {
  // Try to login first
  const loginResult = loginUser(config.auth.testUser);
  
  if (loginResult.success) {
    authTokens.testUser = loginResult.token;
    authTokens.refreshToken = loginResult.refreshToken;
    return loginResult;
  }
  
  // If login fails, try to register
  const registerResult = registerUser(config.auth.testUser);
  
  if (registerResult.success) {
    authTokens.testUser = registerResult.token;
    return registerResult;
  }
  
  log('error', 'Failed to setup test user authentication');
  return { success: false };
}

/**
 * Setup admin user authentication
 */
export function setupAdminUserAuth() {
  // Try to login first
  const loginResult = loginUser(config.auth.adminUser);
  
  if (loginResult.success) {
    authTokens.adminUser = loginResult.token;
    return loginResult;
  }
  
  // If login fails, try to register
  const registerResult = registerUser(config.auth.adminUser);
  
  if (registerResult.success) {
    authTokens.adminUser = registerResult.token;
    return registerResult;
  }
  
  log('error', 'Failed to setup admin user authentication');
  return { success: false };
}

/**
 * Get test user token
 */
export function getTestUserToken() {
  return authTokens.testUser;
}

/**
 * Get admin user token
 */
export function getAdminUserToken() {
  return authTokens.adminUser;
}

/**
 * Verify MFA (if required)
 */
export function verifyMFA(mfaToken, code, type = 'totp') {
  const url = getApiUrl(endpoints.auth.verifyMfa);
  const payload = {
    sessionToken: mfaToken,
    code: code,
    type: type
  };
  
  log('info', `Verifying MFA with type: ${type}`);
  
  const response = http.post(url, JSON.stringify(payload), {
    headers: getBasicHeaders()
  });
  
  const success = validateResponse(response, 200, 'MFA verification');
  
  if (success && response.json()) {
    const data = response.json();
    log('info', 'MFA verified successfully');
    return {
      success: true,
      token: data.token || data.accessToken || data.data?.token,
      refreshToken: data.refreshToken || data.data?.refreshToken
    };
  } else {
    log('error', 'MFA verification failed', response.json());
    return { success: false, error: response.json() };
  }
}

/**
 * Get user sessions
 */
export function getUserSessions(token) {
  const url = getApiUrl(endpoints.auth.activeSessions);
  
  const response = http.get(url, {
    headers: getAuthHeaders(token)
  });
  
  const success = validateResponse(response, 200, 'Get user sessions');
  
  if (success && response.json()) {
    return { success: true, sessions: response.json().data?.sessions || [] };
  } else {
    return { success: false, error: response.json() };
  }
}

/**
 * Terminate user session
 */
export function terminateSession(token, sessionId) {
  const url = getApiUrl(endpoints.auth.terminateSession);
  const payload = { sessionId: sessionId };
  
  const response = http.post(url, JSON.stringify(payload), {
    headers: getAuthHeaders(token)
  });
  
  const success = validateResponse(response, 200, 'Terminate session');
  
  return { success: success };
}

/**
 * Create test data for various entities
 */
export function createTestData() {
  if (!config.testData.create) {
    log('info', 'Test data creation disabled');
    return { success: true };
  }
  
  log('info', 'Creating test data...');
  
  const token = getTestUserToken();
  if (!token) {
    log('error', 'No authentication token available for test data creation');
    return { success: false };
  }
  
  // Create test users
  for (let i = 0; i < config.testData.generateUsers; i++) {
    const userData = {
      name: `${config.testData.prefix}user-${i}`,
      email: `${config.testData.prefix}user-${i}@example.com`,
      password: 'TestPassword123!'
    };
    
    const result = registerUser(userData);
    if (result.success) {
      testData.users.push(result.user);
    }
  }
  
  // Create test tenants
  for (let i = 0; i < config.testData.generateTenants; i++) {
    const tenantData = {
      name: `${config.testData.prefix}tenant-${i}`,
      domain: `${config.testData.prefix}tenant-${i}.example.com`,
      description: `Test tenant ${i}`
    };
    
    const result = createTenant(token, tenantData);
    if (result.success) {
      testData.tenants.push(result.tenant);
    }
  }
  
  // Create test projects
  for (let i = 0; i < config.testData.generateProjects; i++) {
    const projectData = {
      name: `${config.testData.prefix}project-${i}`,
      description: `Test project ${i}`,
      status: 'active'
    };
    
    const result = createProject(token, projectData);
    if (result.success) {
      testData.projects.push(result.project);
    }
  }
  
  // Create test services
  for (let i = 0; i < config.testData.generateServices; i++) {
    const serviceData = {
      name: `${config.testData.prefix}service-${i}`,
      description: `Test service ${i}`,
      category: 'api',
      status: 'active'
    };
    
    const result = createService(token, serviceData);
    if (result.success) {
      testData.services.push(result.service);
    }
  }
  
  log('info', `Test data created: ${testData.users.length} users, ${testData.tenants.length} tenants, ${testData.projects.length} projects, ${testData.services.length} services`);
  
  return { success: true, data: testData };
}

/**
 * Clean up test data
 */
export function cleanupTestData() {
  if (!config.testData.cleanup) {
    log('info', 'Test data cleanup disabled');
    return { success: true };
  }
  
  log('info', 'Cleaning up test data...');
  
  const token = getTestUserToken();
  if (!token) {
    log('error', 'No authentication token available for test data cleanup');
    return { success: false };
  }
  
  // Clean up services
  testData.services.forEach(service => {
    if (service.id) {
      deleteService(token, service.id);
    }
  });
  
  // Clean up projects
  testData.projects.forEach(project => {
    if (project.id) {
      deleteProject(token, project.id);
    }
  });
  
  // Clean up tenants
  testData.tenants.forEach(tenant => {
    if (tenant.id) {
      deleteTenant(token, tenant.id);
    }
  });
  
  // Clean up users
  testData.users.forEach(user => {
    if (user.id) {
      deleteUser(token, user.id);
    }
  });
  
  log('info', 'Test data cleanup completed');
  
  return { success: true };
}

/**
 * Helper functions for creating entities
 */
function createTenant(token, tenantData) {
  const url = getApiUrl(endpoints.tenants.create);
  
  const response = http.post(url, JSON.stringify(tenantData), {
    headers: getAuthHeaders(token)
  });
  
  const success = validateResponse(response, 201, 'Create tenant');
  
  if (success && response.json()) {
    return { success: true, tenant: response.json().data || response.json() };
  } else {
    return { success: false, error: response.json() };
  }
}

function createProject(token, projectData) {
  const url = getApiUrl(endpoints.projects.create);
  
  const response = http.post(url, JSON.stringify(projectData), {
    headers: getAuthHeaders(token)
  });
  
  const success = validateResponse(response, 201, 'Create project');
  
  if (success && response.json()) {
    return { success: true, project: response.json().data || response.json() };
  } else {
    return { success: false, error: response.json() };
  }
}

function createService(token, serviceData) {
  const url = getApiUrl(endpoints.services.create);
  
  const response = http.post(url, JSON.stringify(serviceData), {
    headers: getAuthHeaders(token)
  });
  
  const success = validateResponse(response, 201, 'Create service');
  
  if (success && response.json()) {
    return { success: true, service: response.json().data || response.json() };
  } else {
    return { success: false, error: response.json() };
  }
}

/**
 * Helper functions for deleting entities
 */
function deleteUser(token, userId) {
  const url = getApiUrl(endpoints.users.delete(userId));
  
  const response = http.del(url, null, {
    headers: getAuthHeaders(token)
  });
  
  return validateResponse(response, 200, 'Delete user');
}

function deleteTenant(token, tenantId) {
  const url = getApiUrl(endpoints.tenants.delete(tenantId));
  
  const response = http.del(url, null, {
    headers: getAuthHeaders(token)
  });
  
  return validateResponse(response, 200, 'Delete tenant');
}

function deleteProject(token, projectId) {
  const url = getApiUrl(endpoints.projects.delete(projectId));
  
  const response = http.del(url, null, {
    headers: getAuthHeaders(token)
  });
  
  return validateResponse(response, 200, 'Delete project');
}

function deleteService(token, serviceId) {
  const url = getApiUrl(endpoints.services.delete(serviceId));
  
  const response = http.del(url, null, {
    headers: getAuthHeaders(token)
  });
  
  return validateResponse(response, 200, 'Delete service');
}

/**
 * Get test data
 */
export function getTestData() {
  return testData;
}

/**
 * Test authentication flow with error scenarios
 */
export function testAuthenticationFlow() {
  log('info', 'Testing authentication flow...');
  
  // Test invalid login
  const invalidLogin = loginUser({
    email: 'invalid@example.com',
    password: 'wrongpassword'
  });
  
  check(invalidLogin, {
    'Invalid login should fail': (r) => !r.success
  });
  
  // Test valid login
  const validLogin = loginUser(config.auth.testUser);
  
  check(validLogin, {
    'Valid login should succeed': (r) => r.success,
    'Login should return token': (r) => r.token !== null
  });
  
  if (validLogin.success && validLogin.refreshToken) {
    // Test token refresh
    const refreshResult = refreshAuthToken(validLogin.refreshToken);
    
    check(refreshResult, {
      'Token refresh should succeed': (r) => r.success,
      'Refresh should return new token': (r) => r.token !== null
    });
    
    // Test logout
    const logoutResult = logoutUser(validLogin.token);
    
    check(logoutResult, {
      'Logout should succeed': (r) => r.success
    });
  }
  
  log('info', 'Authentication flow test completed');
}

// Export setup and teardown functions for k6
export function setupAuth() {
  log('info', 'Setting up authentication for tests');
  
  const users = authHelper.setupTestUsers();
  
  // Login all users to get tokens
  for (const user of users) {
    authHelper.login(user.email, user.password);
  }
  
  return {
    users,
    defaultUser: authHelper.getUser(config.auth.testUser.email),
    adminUser: authHelper.getUser(config.auth.adminUser.email),
    helper: authHelper
  };
}

export function teardownAuth(authData) {
  log('info', 'Tearing down authentication');
  
  if (authData && authData.helper) {
    authData.helper.cleanupTestUsers();
  } else if (authHelper && typeof authHelper.cleanupTestUsers === 'function') {
    authHelper.cleanupTestUsers();
  } else {
    log('info', 'No cleanup method available - skipping cleanup');
  }
}

// Export the helper instance and useful functions
export { authHelper };

export function getAuthenticatedHeaders(email = null) {
  const user = email ? authHelper.getUser(email) : authHelper.getRandomUser();
  if (!user) {
    return getAuthHeaders();
  }
  return authHelper.getAuthHeaders(user.email);
}

export function getRandomAuthenticatedUser() {
  return authHelper.getRandomUser();
}

export function performQuickLogin(email = null, password = null) {
  if (email && password) {
    return authHelper.login(email, password);
  }
  
  const user = authHelper.getRandomUser();
  if (user) {
    return authHelper.login(user.email, user.password);
  }
  
  return { success: false, error: 'No user available for login' };
}

export function verifyAuthentication(email) {
  return authHelper.verifyToken(email);
}

// Export test scenarios
export const authScenarios = {
  // Basic login/logout flow
  basicFlow: (email = null, password = null) => {
    return group('Basic Auth Flow', () => {
      const user = email && password ? { email, password } : authHelper.getRandomUser();
      if (!user) return { success: false, error: 'No user available' };
      
      const loginResult = authHelper.login(user.email, user.password);
      if (loginResult.success) {
        const logoutResult = authHelper.logout(user.email);
        return { success: logoutResult.success, user };
      }
      return loginResult;
    });
  },

  // Token refresh flow
  tokenRefreshFlow: (email = null) => {
    return group('Token Refresh Flow', () => {
      const user = email ? authHelper.getUser(email) : authHelper.getRandomUser();
      if (!user) return { success: false, error: 'No user available' };
      
      const refreshResult = authHelper.refreshToken(user.email);
      return refreshResult;
    });
  },

  // Session management flow
  sessionManagementFlow: (email = null) => {
    return group('Session Management Flow', () => {
      const user = email ? authHelper.getUser(email) : authHelper.getRandomUser();
      if (!user) return { success: false, error: 'No user available' };
      
      const analytics = authHelper.getSessionAnalytics(user.email);
      const sessions = authHelper.getActiveSessions(user.email);
      const suspicious = authHelper.checkSuspiciousActivity(user.email);
      
      return {
        success: analytics.success && sessions.success && suspicious.success,
        analytics: analytics.data,
        sessions: sessions.data,
        suspicious: suspicious.data
      };
    });
  },

  // Full authentication test
  fullAuthTest: (email = null, password = null) => {
    return group('Full Auth Test', () => {
      const user = email && password ? { email, password } : authHelper.getRandomUser();
      if (!user) return { success: false, error: 'No user available' };
      
      // Login
      const loginResult = authHelper.login(user.email, user.password);
      if (!loginResult.success) return loginResult;
      
      // Verify token
      const tokenValid = authHelper.verifyToken(user.email);
      if (!tokenValid) return { success: false, error: 'Token verification failed' };
      
      // Get session data
      const analytics = authHelper.getSessionAnalytics(user.email);
      const sessions = authHelper.getActiveSessions(user.email);
      
      // Refresh token
      const refreshResult = authHelper.refreshToken(user.email);
      
      // Logout
      const logoutResult = authHelper.logout(user.email);
      
      return {
        success: analytics.success && sessions.success && refreshResult.success && logoutResult.success,
        user,
        results: {
          login: loginResult,
          analytics: analytics.data,
          sessions: sessions.data,
          refresh: refreshResult,
          logout: logoutResult
        }
      };
    });
  }
}; 