/**
 * Configuration utility for k6 tests
 * Loads environment variables and provides default values
 */

// Helper function to get environment variable with default value
function getEnv(key, defaultValue = '') {
  return __ENV[key] || defaultValue;
}

// Helper function to get boolean environment variable
function getBoolEnv(key, defaultValue = false) {
  const value = getEnv(key, defaultValue.toString());
  return value === 'true' || value === '1';
}

// Helper function to get number environment variable
function getNumberEnv(key, defaultValue = 0) {
  const value = getEnv(key, defaultValue.toString());
  return parseInt(value, 10) || defaultValue;
}

// Helper function to get array environment variable
function getArrayEnv(key, defaultValue = []) {
  const value = getEnv(key, '');
  return value ? value.split(',').map(item => item.trim()) : defaultValue;
}

// Base configuration
export const config = {
  // Base settings
  baseUrl: getEnv('BASE_URL', 'http://localhost:3000'),
  testEnv: getEnv('TEST_ENV', 'development'),
  
  // Authentication
  auth: {
    testUser: {
      email: getEnv('TEST_USER_EMAIL', 'test@example.com'),
      password: getEnv('TEST_USER_PASSWORD', 'TestPassword123!'),
      name: getEnv('TEST_USER_NAME', 'Test User')
    },
    adminUser: {
      email: getEnv('ADMIN_USER_EMAIL', 'admin@example.com'),
      password: getEnv('ADMIN_USER_PASSWORD', 'AdminPassword123!'),
      name: getEnv('ADMIN_USER_NAME', 'Admin User')
    },
    jwtSecret: getEnv('JWT_SECRET', 'your-jwt-secret-key-here-at-least-32-characters')
  },
  
  // Tenant configuration
  tenant: {
    defaultId: getEnv('DEFAULT_TENANT_ID', 'default-tenant'),
    testName: getEnv('TEST_TENANT_NAME', 'Test Tenant'),
    testDomain: getEnv('TEST_TENANT_DOMAIN', 'test.example.com')
  },
  
  // Test scenarios
  scenarios: {
    current: getEnv('TEST_SCENARIO', 'smoke'),
    vus: {
      smoke: getNumberEnv('SMOKE_VUS', 1),
      load: getNumberEnv('LOAD_VUS', 10),
      stress: getNumberEnv('STRESS_VUS', 50),
      spike: getNumberEnv('SPIKE_VUS', 100),
      volume: getNumberEnv('VOLUME_VUS', 5),
      soak: getNumberEnv('SOAK_VUS', 10),
      auth: getNumberEnv('AUTH_VUS', 5),
      coverage: getNumberEnv('COVERAGE_VUS', 1)
    },
    duration: {
      smoke: getEnv('SMOKE_DURATION', '30s'),
      load: getEnv('LOAD_DURATION', '5m'),
      stress: getEnv('STRESS_DURATION', '10m'),
      spike: getEnv('SPIKE_DURATION', '2m'),
      volume: getEnv('VOLUME_DURATION', '10m'),
      soak: getEnv('SOAK_DURATION', '30m'),
      auth: getEnv('AUTH_DURATION', '5m'),
      coverage: getEnv('COVERAGE_DURATION', '1')
    },
    rampUp: {
      load: getEnv('LOAD_RAMP_UP', '2m'),
      stress: getEnv('STRESS_RAMP_UP', '5m')
    },
    rampDown: {
      load: getEnv('LOAD_RAMP_DOWN', '2m'),
      stress: getEnv('STRESS_RAMP_DOWN', '5m')
    }
  },
  
  // Performance thresholds
  thresholds: {
    responseTime: {
      p95: getNumberEnv('RESPONSE_TIME_P95_THRESHOLD', 2000),
      p99: getNumberEnv('RESPONSE_TIME_P99_THRESHOLD', 5000),
      avg: getNumberEnv('RESPONSE_TIME_AVG_THRESHOLD', 1000)
    },
    errorRate: {
      general: getNumberEnv('ERROR_RATE_THRESHOLD', 10),
      auth: getNumberEnv('AUTH_ERROR_RATE_THRESHOLD', 5)
    },
    requestRate: {
      min: getNumberEnv('MIN_REQUEST_RATE', 1),
      max: getNumberEnv('MAX_REQUEST_RATE', 100)
    }
  },
  
  // Test data
  testData: {
    usersCount: getNumberEnv('TEST_USERS_COUNT', 10),
    prefixes: {
      user: getEnv('TEST_USER_PREFIX', 'k6test_user_'),
      project: getEnv('TEST_PROJECT_PREFIX', 'k6test_project_'),
      service: getEnv('TEST_SERVICE_PREFIX', 'k6test_service_'),
      tenant: getEnv('TEST_TENANT_PREFIX', 'k6test_tenant_')
    }
  },
  
  // Endpoint testing flags
  endpoints: {
    auth: getBoolEnv('TEST_AUTH_ENDPOINTS', true),
    user: getBoolEnv('TEST_USER_ENDPOINTS', true),
    health: getBoolEnv('TEST_HEALTH_ENDPOINTS', true),
    tenant: getBoolEnv('TEST_TENANT_ENDPOINTS', true),
    project: getBoolEnv('TEST_PROJECT_ENDPOINTS', true),
    service: getBoolEnv('TEST_SERVICE_ENDPOINTS', true),
    notification: getBoolEnv('TEST_NOTIFICATION_ENDPOINTS', true),
    file: getBoolEnv('TEST_FILE_ENDPOINTS', true),
    cache: getBoolEnv('TEST_CACHE_ENDPOINTS', true),
    job: getBoolEnv('TEST_JOB_ENDPOINTS', true),
    mfa: getBoolEnv('TEST_MFA_ENDPOINTS', true),
    webauthn: getBoolEnv('TEST_WEBAUTHN_ENDPOINTS', false),
    sso: getBoolEnv('TEST_SSO_ENDPOINTS', false),
    observability: getBoolEnv('TEST_OBSERVABILITY_ENDPOINTS', true),
    metrics: getBoolEnv('TEST_METRICS_ENDPOINTS', true),
    systemMetrics: getBoolEnv('TEST_SYSTEM_METRICS_ENDPOINTS', true),
    webPush: getBoolEnv('TEST_WEB_PUSH_ENDPOINTS', false)
  },
  
  // Reporting
  reporting: {
    enableHtml: getBoolEnv('ENABLE_HTML_REPORT', true),
    enableJson: getBoolEnv('ENABLE_JSON_REPORT', true),
    enableConsole: getBoolEnv('ENABLE_CONSOLE_REPORT', true),
    htmlFile: getEnv('HTML_REPORT_FILE', 'k6-report.html'),
    jsonFile: getEnv('JSON_REPORT_FILE', 'k6-results.json'),
    summaryFile: getEnv('SUMMARY_REPORT_FILE', 'k6-summary.txt')
  },
  
  // Advanced settings
  advanced: {
    requestTimeout: getNumberEnv('REQUEST_TIMEOUT', 30),
    thinkTime: {
      min: getNumberEnv('THINK_TIME_MIN', 1),
      max: getNumberEnv('THINK_TIME_MAX', 3)
    },
    batchSize: getNumberEnv('BATCH_SIZE', 10),
    maxRetries: getNumberEnv('MAX_RETRIES', 3),
    retryDelay: getNumberEnv('RETRY_DELAY', 1000)
  },
  
  // Debugging
  debug: {
    enabled: getBoolEnv('DEBUG_MODE', false),
    logLevel: getEnv('LOG_LEVEL', 'info'),
    logRequests: getBoolEnv('LOG_REQUESTS', false),
    logResponses: getBoolEnv('LOG_RESPONSES', false)
  },
  
  // Security
  security: {
    skipSslVerification: getBoolEnv('SKIP_SSL_VERIFICATION', false),
    apiKey: getEnv('API_KEY', '')
  },
  
  // Cache testing
  cache: {
    testKeys: getNumberEnv('CACHE_TEST_KEYS', 100),
    testTtl: getNumberEnv('CACHE_TEST_TTL', 300)
  },
  
  // File upload testing
  fileUpload: {
    testFileSizeKb: getNumberEnv('TEST_FILE_SIZE_KB', 100),
    testFileTypes: getArrayEnv('TEST_FILE_TYPES', ['jpg', 'png', 'pdf', 'txt']),
    maxFileSizeMb: getNumberEnv('MAX_FILE_SIZE_MB', 10)
  },
  
  // Notification testing
  notification: {
    testTypes: getArrayEnv('TEST_NOTIFICATION_TYPES', ['email', 'sms', 'push', 'webhook']),
    batchSize: getNumberEnv('NOTIFICATION_BATCH_SIZE', 5)
  },
  
  // WebSocket testing
  websocket: {
    connectionTimeout: getNumberEnv('WS_CONNECTION_TIMEOUT', 10000),
    messageInterval: getNumberEnv('WS_MESSAGE_INTERVAL', 1000),
    keepAlive: getBoolEnv('WS_KEEP_ALIVE', true)
  },
  
  // Rate limiting
  rateLimit: {
    requestsPerMinute: getNumberEnv('RATE_LIMIT_REQUESTS_PER_MINUTE', 60),
    burstSize: getNumberEnv('RATE_LIMIT_BURST_SIZE', 10)
  },
  
  // Monitoring
  monitoring: {
    prometheusUrl: getEnv('PROMETHEUS_URL', 'http://localhost:9090'),
    grafanaUrl: getEnv('GRAFANA_URL', 'http://localhost:3001'),
    lokiUrl: getEnv('LOKI_URL', 'http://localhost:3100')
  },
  
  // CI/CD
  ci: {
    mode: getBoolEnv('CI_MODE', false),
    parallelTests: getBoolEnv('PARALLEL_TESTS', false),
    failOnThresholdBreach: getBoolEnv('FAIL_ON_THRESHOLD_BREACH', true)
  },
  
  // Custom headers
  customHeaders: {
    header1: {
      name: getEnv('CUSTOM_HEADER_1_NAME', 'X-Custom-Header'),
      value: getEnv('CUSTOM_HEADER_1_VALUE', 'test-value')
    }
  },
  
  // Load balancer testing
  loadBalancer: {
    endpoints: getArrayEnv('LOAD_BALANCER_ENDPOINTS', ['http://localhost:3000']),
    enabled: getBoolEnv('ENABLE_LOAD_BALANCER_TESTING', false)
  }
};

// Helper function to get API endpoint URL
export function getApiUrl(endpoint) {
  return `${config.baseUrl}${endpoint}`;
}

// Helper function to get basic headers
export function getBasicHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
  
  if (config.tenant.defaultId) {
    headers['X-Tenant-ID'] = config.tenant.defaultId;
  }
  
  if (config.security.apiKey) {
    headers['X-API-Key'] = config.security.apiKey;
  }
  
  return headers;
}

// Helper function to get headers with authentication
export function getAuthHeaders(token) {
  const headers = getBasicHeaders();
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  // Add custom headers
  if (config.customHeaders.header1.name && config.customHeaders.header1.value) {
    headers[config.customHeaders.header1.name] = config.customHeaders.header1.value;
  }
  
  return headers;
}

// Helper function to get request options
export function getRequestOptions(token, additionalOptions = {}) {
  return {
    headers: getAuthHeaders(token),
    timeout: `${config.advanced.requestTimeout}s`,
    ...additionalOptions
  };
}

// Helper function to log debug information
export function log(level, message, data = null) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
  
  if (config.debug.enabled || level === 'error') {
    if (data) {
      console.log(logMessage, JSON.stringify(data, null, 2));
    } else {
      console.log(logMessage);
    }
  }
}

// Alias for backward compatibility
export function debugLog(message, data = null) {
  log('debug', message, data);
}

// Helper function to validate response
export function validateResponse(response, expectedStatus = 200, context = 'Request') {
  const isValid = response.status === expectedStatus;
  
  if (!isValid) {
    log('error', `${context} validation failed`, {
      expected: expectedStatus,
      actual: response.status,
      body: response.body
    });
  }
  
  return isValid;
}

// Helper function to get think time
export function getThinkTime() {
  const min = config.advanced.thinkTime.min;
  const max = config.advanced.thinkTime.max;
  return Math.random() * (max - min) + min;
}

// API endpoints configuration
export const endpoints = {
  auth: {
    register: '/api/auth/register',
    login: '/api/auth/login',
    logout: '/api/auth/logout',
    refresh: '/api/auth/refresh-token',
    mfa: '/api/auth/mfa/verify',
    sessions: '/api/auth/sessions',
    analytics: '/api/auth/analytics',
    sessionsAnalytics: '/api/auth/sessions/analytics',
    sessionsActive: '/api/auth/sessions/active',
    sessionsTerminateOthers: '/api/auth/sessions/terminate-others',
    sessionsSuspicious: '/api/auth/sessions/suspicious'
  },
  health: {
    basic: '/health',
    detailed: '/api/health', 
    liveness: '/api/health/livez',
    readiness: '/api/health/readyz',
    dashboard: '/api/health/dashboard'
  },
  users: {
    list: '/api/users',
    create: '/api/users',
    get: '/api/users/:id',
    update: '/api/users/:id',
    delete: '/api/users/:id',
    me: '/api/users/me'
  },
  tenants: {
    list: '/api/tenants',
    create: '/api/tenants',
    get: '/api/tenants/:id',
    update: '/api/tenants/:id',
    delete: '/api/tenants/:id'
  },
  projects: {
    list: '/api/projects',
    create: '/api/projects',
    get: '/api/projects/:id',
    update: '/api/projects/:id',
    delete: '/api/projects/:id'
  },
  services: {
    list: '/api/services',
    create: '/api/services',
    get: '/api/services/:id',
    update: '/api/services/:id',
    delete: '/api/services/:id'
  },
  notifications: {
    list: '/api/notifications',
    create: '/api/notifications',
    get: '/api/notifications/:id',
    markRead: '/api/notifications/:id/read'
  },
  files: {
    upload: '/api/files/upload',
    download: '/api/files/:id/download',
    list: '/api/files',
    get: '/api/files/:id',
    delete: '/api/files/:id'
  },
  cache: {
    get: '/api/cache/:key',
    set: '/api/cache/:key',
    delete: '/api/cache/:key',
    clear: '/api/cache/clear',
    stats: '/api/cache/stats'
  },
  jobs: {
    list: '/api/jobs',
    create: '/api/jobs',
    get: '/api/jobs/:id',
    cancel: '/api/jobs/:id/cancel'
  },
  metrics: {
    prometheus: '/metrics',
    custom: '/api/metrics/custom'
  },
  observability: {
    health: '/api/observability/health',
    metrics: '/api/observability/metrics',
    traces: '/api/observability/traces'
  }
};

// Export configuration for use in tests
export default config; 