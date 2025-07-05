import { check, group, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';

// Import test modules
import { authTests } from './tests/auth.js';
import { healthTests } from './tests/health.js';
import { userTests } from './tests/user.js';
import { tenantTests } from './tests/tenant.js';
import { projectTests } from './tests/project.js';
import { serviceTests } from './tests/service.js';
import { notificationTests } from './tests/notification.js';
import { fileTests, cacheTests, observabilityTests, webPushTests, jobTests, mfaTests, webauthnTests, ssoTests, metricsTests, systemMetricsTests } from './tests/_placeholder-modules.js';

// Import utilities
import { config } from './utils/config.js';
import { setupAuth, teardownAuth } from './utils/auth-helper.js';

// Custom metrics
export const authErrors = new Counter('auth_errors');
export const authSuccess = new Rate('auth_success_rate');
export const apiResponseTime = new Trend('api_response_time');
export const endpointCoverage = new Counter('endpoint_coverage');

// Test scenarios configuration
export const options = {
  scenarios: {
    // Smoke test - basic functionality
    smoke: {
      executor: 'constant-vus',
      vus: 1,
      duration: '30s',
      tags: { test_type: 'smoke' },
      env: { TEST_SCENARIO: 'smoke' }
    },
    
    // Load test - normal expected load
    load: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '2m', target: 10 },
        { duration: '5m', target: 10 },
        { duration: '2m', target: 0 }
      ],
      tags: { test_type: 'load' },
      env: { TEST_SCENARIO: 'load' }
    },
    
    // Stress test - high load
    stress: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '2m', target: 10 },
        { duration: '5m', target: 20 },
        { duration: '5m', target: 40 },
        { duration: '2m', target: 20 },
        { duration: '2m', target: 0 }
      ],
      tags: { test_type: 'stress' },
      env: { TEST_SCENARIO: 'stress' }
    },
    
    // Spike test - sudden traffic spikes
    spike: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: 10 },
        { duration: '30s', target: 100 },
        { duration: '1m', target: 100 },
        { duration: '30s', target: 10 },
        { duration: '30s', target: 0 }
      ],
      tags: { test_type: 'spike' },
      env: { TEST_SCENARIO: 'spike' }
    },
    
    // Volume test - large amounts of data
    volume: {
      executor: 'constant-vus',
      vus: 5,
      duration: '10m',
      tags: { test_type: 'volume' },
      env: { TEST_SCENARIO: 'volume' }
    },
    
    // Soak test - extended duration
    soak: {
      executor: 'constant-vus',
      vus: 10,
      duration: '30m',
      tags: { test_type: 'soak' },
      env: { TEST_SCENARIO: 'soak' }
    },
    
    // Authentication focused test
    auth_focused: {
      executor: 'constant-vus',
      vus: 5,
      duration: '5m',
      tags: { test_type: 'auth_focused' },
      env: { TEST_SCENARIO: 'auth_focused' }
    },
    
    // API coverage test - hit all endpoints once
    api_coverage: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 1,
      tags: { test_type: 'api_coverage' },
      env: { TEST_SCENARIO: 'api_coverage' }
    }
  },
  
  // Performance thresholds
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests should be below 2s
    http_req_failed: ['rate<0.1'], // Error rate should be below 10%
    auth_success_rate: ['rate>0.9'], // Auth success rate should be above 90%
    checks: ['rate>0.9'] // Check success rate should be above 90%
  },
  
  // Global configuration
  noConnectionReuse: false,
  userAgent: 'k6-honobp-test-suite/1.0',
  
  // Test data
  ext: {
    loadimpact: {
      distribution: {
        'amazon:us:ashburn': { loadZone: 'amazon:us:ashburn', percent: 100 }
      }
    }
  }
};

// Setup function - runs once before all tests
export function setup() {
  console.log('🚀 Starting HonoBP API Test Suite');
  console.log(`📊 Test Scenario: ${__ENV.TEST_SCENARIO || 'default'}`);
  console.log(`🌐 Target URL: ${config.BASE_URL}`);
  
  // Setup authentication for tests that need it
  const authData = setupAuth();
  
  return {
    authData,
    startTime: Date.now()
  };
}

// Main test function
export default function(data) {
  const scenario = __ENV.TEST_SCENARIO || 'default';
  
  // Group tests by scenario
  group('API Test Suite', () => {
    
    // Always run health checks first
    group('Health Checks', () => {
      healthTests();
    });
    
    // Run authentication tests
    group('Authentication', () => {
      authTests(data.authData);
    });
    
    // Scenario-specific test execution
    switch (scenario) {
      case 'smoke':
        runSmokeTests(data);
        break;
      case 'load':
      case 'stress':
      case 'spike':
        runPerformanceTests(data);
        break;
      case 'volume':
        runVolumeTests(data);
        break;
      case 'soak':
        runSoakTests(data);
        break;
      case 'auth_focused':
        runAuthFocusedTests(data);
        break;
      case 'api_coverage':
        runApiCoverageTests(data);
        break;
      default:
        runDefaultTests(data);
    }
  });
  
  // Add small sleep to avoid overwhelming the server
  sleep(Math.random() * 2);
}

// Scenario-specific test functions
function runSmokeTests(data) {
  group('Smoke Tests', () => {
    // Basic functionality tests
    userTests(data.authData, 'smoke');
    tenantTests(data.authData, 'smoke');
    projectTests(data.authData, 'smoke');
  });
}

function runPerformanceTests(data) {
  group('Performance Tests', () => {
    // Focus on high-traffic endpoints
    authTests(data.authData);
    userTests(data.authData, 'performance');
    healthTests();
  });
}

function runVolumeTests(data) {
  group('Volume Tests', () => {
    // Test with large amounts of data
    userTests(data.authData, 'volume');
    notificationTests(data.authData, 'volume');
    fileTests(data.authData, 'volume');
  });
}

function runSoakTests(data) {
  group('Soak Tests', () => {
    // Extended duration tests
    authTests(data.authData);
    userTests(data.authData, 'soak');
    healthTests();
    
    // Longer sleep for soak tests
    sleep(5);
  });
}

function runAuthFocusedTests(data) {
  group('Authentication Focused Tests', () => {
    authTests(data.authData);
    mfaTests(data.authData);
    webauthnTests(data.authData);
    ssoTests(data.authData);
  });
}

function runApiCoverageTests(data) {
  group('API Coverage Tests', () => {
    // Hit all endpoints at least once
    authTests(data.authData);
    userTests(data.authData, 'coverage');
    tenantTests(data.authData, 'coverage');
    projectTests(data.authData, 'coverage');
    serviceTests(data.authData, 'coverage');
    notificationTests(data.authData, 'coverage');
    fileTests(data.authData, 'coverage');
    cacheTests(data.authData, 'coverage');
    observabilityTests(data.authData, 'coverage');
    webPushTests(data.authData, 'coverage');
    jobTests(data.authData, 'coverage');
    mfaTests(data.authData, 'coverage');
    webauthnTests(data.authData, 'coverage');
    ssoTests(data.authData, 'coverage');
    metricsTests(data.authData, 'coverage');
    systemMetricsTests(data.authData, 'coverage');
  });
}

function runDefaultTests(data) {
  group('Default Tests', () => {
    userTests(data.authData);
    tenantTests(data.authData);
    projectTests(data.authData);
    serviceTests(data.authData);
  });
}

// Teardown function - runs once after all tests
export function teardown(data) {
  console.log('🧹 Cleaning up test data');
  teardownAuth(data.authData);
  
  const duration = (Date.now() - data.startTime) / 1000;
  console.log(`✅ Test suite completed in ${duration}s`);
}

// Custom summary report
export function handleSummary(data) {
  const summary = {
    'summary.txt': textSummary(data, { indent: ' ', enableColors: true }),
    'summary.html': htmlReport(data),
    'summary.json': JSON.stringify(data, null, 2)
  };
  
  console.log('\n📈 Test Summary:');
  console.log(`Total Requests: ${data.metrics.http_reqs.values.count}`);
  console.log(`Failed Requests: ${data.metrics.http_req_failed.values.count}`);
  console.log(`Average Response Time: ${data.metrics.http_req_duration.values.avg.toFixed(2)}ms`);
  console.log(`95th Percentile: ${data.metrics.http_req_duration.values['p(95)'].toFixed(2)}ms`);
  
  return summary;
} 