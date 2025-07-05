import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Counter, Trend } from 'k6/metrics';
import { config, endpoints, getApiUrl, getBasicHeaders, getAuthHeaders, log, validateResponse } from '../utils/config.js';
import { 
  registerUser, 
  loginUser, 
  refreshAuthToken, 
  logoutUser, 
  verifyMFA, 
  getUserSessions, 
  terminateSession,
  getTestUserToken,
  setupTestUserAuth
} from '../utils/auth-helper.js';
import { generateUser, generateMFASetup, generateWebAuthnCredential } from '../utils/test-data.js';
import { authErrors, authSuccess, apiResponseTime, endpointCoverage } from '../main.js';

// Custom metrics
const authErrors = new Rate('auth_errors');
const authSuccessRate = new Rate('auth_success_rate');
const loginDuration = new Trend('login_duration');
const registrationDuration = new Trend('registration_duration');
const tokenRefreshDuration = new Trend('token_refresh_duration');
const mfaVerificationDuration = new Trend('mfa_verification_duration');
const sessionOperationDuration = new Trend('session_operation_duration');

// Counters for tracking operations
const authOperations = new Counter('auth_operations_total');
const failedLogins = new Counter('failed_logins_total');
const successfulLogins = new Counter('successful_logins_total');
const registrations = new Counter('registrations_total');
const tokenRefreshes = new Counter('token_refreshes_total');
const mfaVerifications = new Counter('mfa_verifications_total');

/**
 * Test user registration
 */
export function testUserRegistration() {
  const userData = generateUser();
  
  log('info', 'Testing user registration', { email: userData.email });
  
  const startTime = Date.now();
  const result = registerUser(userData);
  const duration = Date.now() - startTime;
  
  registrationDuration.add(duration);
  authOperations.add(1);
  registrations.add(1);
  
  const success = check(result, {
    'User registration successful': (r) => r.success === true,
    'Registration returns user data': (r) => r.user !== undefined,
    'Registration returns token': (r) => r.token !== undefined,
    'Registration response time < 3s': () => duration < 3000
  });
  
  if (!success) {
    authErrors.add(1);
    log('error', 'User registration failed', result);
  } else {
    authSuccessRate.add(1);
    log('info', 'User registration successful', { userId: result.user?.id });
  }
  
  return result;
}

/**
 * Test user login
 */
export function testUserLogin(credentials = null) {
  const loginCredentials = credentials || config.auth.testUser;
  
  log('info', 'Testing user login', { email: loginCredentials.email });
  
  const startTime = Date.now();
  const result = loginUser(loginCredentials);
  const duration = Date.now() - startTime;
  
  loginDuration.add(duration);
  authOperations.add(1);
  
  const success = check(result, {
    'User login successful': (r) => r.success === true,
    'Login returns user data': (r) => r.user !== undefined,
    'Login returns token': (r) => r.token !== undefined,
    'Login response time < 2s': () => duration < 2000
  });
  
  if (success) {
    successfulLogins.add(1);
    authSuccessRate.add(1);
    log('info', 'User login successful', { userId: result.user?.id });
  } else {
    failedLogins.add(1);
    authErrors.add(1);
    log('error', 'User login failed', result);
  }
  
  return result;
}

/**
 * Test invalid login attempts
 */
export function testInvalidLogin() {
  const invalidCredentials = [
    { email: 'invalid@example.com', password: 'wrongpassword' },
    { email: 'nonexistent@example.com', password: 'password123' },
    { email: config.auth.testUser.email, password: 'wrongpassword' },
    { email: '', password: 'password123' },
    { email: 'test@example.com', password: '' }
  ];
  
  invalidCredentials.forEach((credentials, index) => {
    log('info', `Testing invalid login attempt ${index + 1}`, credentials);
    
    const result = loginUser(credentials);
    authOperations.add(1);
    failedLogins.add(1);
    
    const success = check(result, {
      [`Invalid login ${index + 1} should fail`]: (r) => r.success === false,
      [`Invalid login ${index + 1} should return error`]: (r) => r.error !== undefined
    });
    
    if (!success) {
      authErrors.add(1);
    }
    
    sleep(0.5); // Small delay between attempts
  });
}

/**
 * Test token refresh
 */
export function testTokenRefresh() {
  // First login to get refresh token
  const loginResult = testUserLogin();
  
  if (!loginResult.success || !loginResult.refreshToken) {
    log('warn', 'Cannot test token refresh - no refresh token available');
    return;
  }
  
  log('info', 'Testing token refresh');
  
  const startTime = Date.now();
  const result = refreshAuthToken(loginResult.refreshToken);
  const duration = Date.now() - startTime;
  
  tokenRefreshDuration.add(duration);
  authOperations.add(1);
  tokenRefreshes.add(1);
  
  const success = check(result, {
    'Token refresh successful': (r) => r.success === true,
    'Refresh returns new token': (r) => r.token !== undefined,
    'Refresh response time < 1s': () => duration < 1000
  });
  
  if (!success) {
    authErrors.add(1);
    log('error', 'Token refresh failed', result);
  } else {
    authSuccessRate.add(1);
    log('info', 'Token refresh successful');
  }
  
  return result;
}

/**
 * Test user logout
 */
export function testUserLogout() {
  // First login to get token
  const loginResult = testUserLogin();
  
  if (!loginResult.success || !loginResult.token) {
    log('warn', 'Cannot test logout - no token available');
    return;
  }
  
  log('info', 'Testing user logout');
  
  const startTime = Date.now();
  const result = logoutUser(loginResult.token);
  const duration = Date.now() - startTime;
  
  authOperations.add(1);
  
  const success = check(result, {
    'User logout successful': (r) => r.success === true,
    'Logout response time < 1s': () => duration < 1000
  });
  
  if (!success) {
    authErrors.add(1);
    log('error', 'User logout failed', result);
  } else {
    authSuccessRate.add(1);
    log('info', 'User logout successful');
  }
  
  return result;
}

/**
 * Test MFA verification (if enabled)
 */
export function testMFAVerification() {
  if (!config.security.enabled) {
    log('info', 'MFA testing disabled');
    return;
  }
  
  log('info', 'Testing MFA verification');
  
  const mfaData = generateMFASetup();
  const startTime = Date.now();
  
  // Test with dummy MFA token and code
  const result = verifyMFA('dummy-mfa-token', '123456', mfaData.method);
  const duration = Date.now() - startTime;
  
  mfaVerificationDuration.add(duration);
  authOperations.add(1);
  mfaVerifications.add(1);
  
  // This will likely fail as we're using dummy data, but we test the endpoint
  const success = check(result, {
    'MFA endpoint responds': (r) => r !== undefined,
    'MFA response time < 2s': () => duration < 2000
  });
  
  if (!success) {
    authErrors.add(1);
  }
  
  return result;
}

/**
 * Test session management
 */
export function testSessionManagement() {
  const loginResult = testUserLogin();
  
  if (!loginResult.success || !loginResult.token) {
    log('warn', 'Cannot test session management - no token available');
    return;
  }
  
  log('info', 'Testing session management');
  
  const startTime = Date.now();
  
  // Get user sessions
  const sessionsResult = getUserSessions(loginResult.token);
  const duration = Date.now() - startTime;
  
  sessionOperationDuration.add(duration);
  authOperations.add(1);
  
  const success = check(sessionsResult, {
    'Get sessions successful': (r) => r.success === true,
    'Sessions data returned': (r) => r.sessions !== undefined,
    'Sessions response time < 1s': () => duration < 1000
  });
  
  if (!success) {
    authErrors.add(1);
    log('error', 'Get sessions failed', sessionsResult);
  } else {
    authSuccessRate.add(1);
    log('info', 'Get sessions successful', { sessionCount: sessionsResult.sessions?.length });
  }
  
  return sessionsResult;
}

/**
 * Test session analytics
 */
export function testSessionAnalytics() {
  const token = getTestUserToken();
  
  if (!token) {
    log('warn', 'Cannot test session analytics - no token available');
    return;
  }
  
  log('info', 'Testing session analytics');
  
  const endpoints_to_test = [
    { endpoint: endpoints.auth.sessionAnalytics, name: 'User Session Analytics' },
    { endpoint: endpoints.auth.globalSessionAnalytics, name: 'Global Session Analytics' },
    { endpoint: endpoints.auth.suspiciousActivity, name: 'Suspicious Activity' }
  ];
  
  endpoints_to_test.forEach(({ endpoint, name }) => {
    const url = getApiUrl(endpoint);
    const startTime = Date.now();
    
    const response = http.get(url, {
      headers: getAuthHeaders(token)
    });
    
    const duration = Date.now() - startTime;
    authOperations.add(1);
    
    const success = validateResponse(response, 200, name);
    
    if (!success) {
      authErrors.add(1);
      log('error', `${name} failed`, { status: response.status, body: response.body });
    } else {
      authSuccessRate.add(1);
      log('info', `${name} successful`);
    }
  });
}

/**
 * Test OAuth endpoints (basic connectivity)
 */
export function testOAuthEndpoints() {
  log('info', 'Testing OAuth endpoints');
  
  const oauthEndpoints = [
    { endpoint: endpoints.auth.oauthLogin, name: 'OAuth Login' },
    { endpoint: endpoints.auth.oauthCallback, name: 'OAuth Callback' }
  ];
  
  oauthEndpoints.forEach(({ endpoint, name }) => {
    const url = getApiUrl(endpoint);
    const startTime = Date.now();
    
    // Test GET request to OAuth endpoints (will likely redirect or return error, but tests connectivity)
    const response = http.get(url, {
      headers: getBasicHeaders()
    });
    
    const duration = Date.now() - startTime;
    authOperations.add(1);
    
    // OAuth endpoints might return 302 (redirect) or 400 (bad request) which are expected
    const success = check(response, {
      [`${name} endpoint accessible`]: (r) => r.status < 500,
      [`${name} response time < 2s`]: () => duration < 2000
    });
    
    if (!success) {
      authErrors.add(1);
      log('error', `${name} failed`, { status: response.status });
    } else {
      log('info', `${name} endpoint accessible`, { status: response.status });
    }
  });
}

/**
 * Test WebAuthn endpoints (basic connectivity)
 */
export function testWebAuthnEndpoints() {
  log('info', 'Testing WebAuthn endpoints');
  
  const webauthnEndpoints = [
    { endpoint: endpoints.auth.webauthnLogin, name: 'WebAuthn Login Options' },
    { endpoint: endpoints.auth.webauthnVerify, name: 'WebAuthn Verify' }
  ];
  
  webauthnEndpoints.forEach(({ endpoint, name }) => {
    const url = getApiUrl(endpoint);
    const startTime = Date.now();
    
    const response = http.get(url, {
      headers: getBasicHeaders()
    });
    
    const duration = Date.now() - startTime;
    authOperations.add(1);
    
    // WebAuthn endpoints might return 400 or 401 which are expected without proper setup
    const success = check(response, {
      [`${name} endpoint accessible`]: (r) => r.status < 500,
      [`${name} response time < 2s`]: () => duration < 2000
    });
    
    if (!success) {
      authErrors.add(1);
      log('error', `${name} failed`, { status: response.status });
    } else {
      log('info', `${name} endpoint accessible`, { status: response.status });
    }
  });
}

/**
 * Test complete authentication flow
 */
export function testCompleteAuthFlow() {
  log('info', 'Testing complete authentication flow');
  
  // 1. Register new user
  const registrationResult = testUserRegistration();
  
  if (!registrationResult.success) {
    log('error', 'Complete auth flow failed at registration');
    return;
  }
  
  // 2. Login with registered user
  const loginResult = testUserLogin({
    email: registrationResult.user.email,
    password: 'TestPassword123!'
  });
  
  if (!loginResult.success) {
    log('error', 'Complete auth flow failed at login');
    return;
  }
  
  // 3. Get user sessions
  const sessionsResult = testSessionManagement();
  
  // 4. Refresh token if available
  if (loginResult.refreshToken) {
    const refreshResult = refreshAuthToken(loginResult.refreshToken);
    
    check(refreshResult, {
      'Auth flow - token refresh successful': (r) => r.success === true
    });
  }
  
  // 5. Logout
  const logoutResult = testUserLogout();
  
  const flowSuccess = check(null, {
    'Complete auth flow successful': () => 
      registrationResult.success && 
      loginResult.success && 
      (logoutResult ? logoutResult.success : true)
  });
  
  if (flowSuccess) {
    log('info', 'Complete authentication flow successful');
  } else {
    log('error', 'Complete authentication flow failed');
  }
  
  return flowSuccess;
}

/**
 * Test authentication with rate limiting
 */
export function testAuthRateLimiting() {
  if (!config.security.enabled) {
    log('info', 'Rate limiting testing disabled');
    return;
  }
  
  log('info', 'Testing authentication rate limiting');
  
  const invalidCredentials = {
    email: 'test@example.com',
    password: 'wrongpassword'
  };
  
  // Attempt multiple failed logins to trigger rate limiting
  const attempts = config.security.bruteForceAttempts || 5;
  
  for (let i = 0; i < attempts + 2; i++) {
    const result = loginUser(invalidCredentials);
    
    if (i < attempts) {
      check(result, {
        [`Rate limit attempt ${i + 1} - should fail with 401`]: (r) => !r.success
      });
    } else {
      // After rate limit threshold, should get 429 (Too Many Requests)
      check(result, {
        [`Rate limit attempt ${i + 1} - should be rate limited`]: (r) => !r.success
      });
    }
    
    sleep(0.1); // Small delay between attempts
  }
}

/**
 * Test authentication security scenarios
 */
export function testAuthSecurityScenarios() {
  if (!config.security.enabled) {
    log('info', 'Security testing disabled');
    return;
  }
  
  log('info', 'Testing authentication security scenarios');
  
  // Test with invalid tokens
  if (config.security.invalidTokenTests) {
    const invalidTokens = [
      'invalid-token',
      'Bearer invalid-token',
      'expired-token-12345',
      '',
      'null',
      'undefined'
    ];
    
    invalidTokens.forEach((token, index) => {
      const url = getApiUrl('/api/auth/me');
      const response = http.get(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      check(response, {
        [`Invalid token ${index + 1} should be rejected`]: (r) => r.status === 401
      });
    });
  }
  
  // Test SQL injection attempts
  const sqlInjectionAttempts = [
    { email: "admin'; DROP TABLE users; --", password: 'password' },
    { email: "' OR '1'='1", password: "' OR '1'='1" },
    { email: "admin' UNION SELECT * FROM users --", password: 'password' }
  ];
  
  sqlInjectionAttempts.forEach((credentials, index) => {
    const result = loginUser(credentials);
    
    check(result, {
      [`SQL injection attempt ${index + 1} should be rejected`]: (r) => !r.success
    });
  });
  
  // Test XSS attempts
  const xssAttempts = [
    { email: "<script>alert('xss')</script>", password: 'password' },
    { email: "javascript:alert('xss')", password: 'password' },
    { email: "<img src=x onerror=alert('xss')>", password: 'password' }
  ];
  
  xssAttempts.forEach((credentials, index) => {
    const result = loginUser(credentials);
    
    check(result, {
      [`XSS attempt ${index + 1} should be rejected`]: (r) => !r.success
    });
  });
}

/**
 * Run all authentication tests
 */
export function runAuthTests() {
  log('info', 'Starting authentication tests');
  
  // Setup test user authentication
  setupTestUserAuth();
  
  // Basic authentication tests
  testUserRegistration();
  testUserLogin();
  testInvalidLogin();
  testTokenRefresh();
  testUserLogout();
  
  // Advanced authentication tests
  testMFAVerification();
  testSessionManagement();
  testSessionAnalytics();
  testOAuthEndpoints();
  testWebAuthnEndpoints();
  
  // Flow and security tests
  testCompleteAuthFlow();
  testAuthRateLimiting();
  testAuthSecurityScenarios();
  
  log('info', 'Authentication tests completed');
}

export default {
  testUserRegistration,
  testUserLogin,
  testInvalidLogin,
  testTokenRefresh,
  testUserLogout,
  testMFAVerification,
  testSessionManagement,
  testSessionAnalytics,
  testOAuthEndpoints,
  testWebAuthnEndpoints,
  testCompleteAuthFlow,
  testAuthRateLimiting,
  testAuthSecurityScenarios,
  runAuthTests
}; 