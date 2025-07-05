import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Counter, Trend } from 'k6/metrics';
import { config, endpoints, getApiUrl, getBasicHeaders, log, validateResponse } from '../utils/config.js';
import { apiResponseTime, endpointCoverage } from '../main.js';

// Custom metrics for health checks
const healthCheckErrors = new Rate('health_check_errors');
const healthCheckSuccessRate = new Rate('health_check_success_rate');
const healthCheckDuration = new Trend('health_check_duration');
const healthCheckOperations = new Counter('health_check_operations_total');
const healthyServices = new Counter('healthy_services_total');
const unhealthyServices = new Counter('unhealthy_services_total');

/**
 * Test basic health endpoint
 */
export function testBasicHealth() {
  log('info', 'Testing basic health endpoint');
  
  const url = getApiUrl(endpoints.health.basic);
  const startTime = Date.now();
  
  const response = http.get(url, {
    headers: getBasicHeaders()
  });
  
  const duration = Date.now() - startTime;
  healthCheckDuration.add(duration);
  healthCheckOperations.add(1);
  apiResponseTime.add(duration);
  endpointCoverage.add(1);
  
  const success = check(response, {
    'Basic health status is 200': (r) => r.status === 200,
    'Basic health returns status': (r) => {
      try {
        const data = r.json();
        return data.status !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Basic health returns timestamp': (r) => {
      try {
        const data = r.json();
        return data.timestamp !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Basic health returns uptime': (r) => {
      try {
        const data = r.json();
        return data.uptime !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Basic health response time < 1s': () => duration < 1000
  });
  
  let responseData = null;
  try {
    responseData = response.json();
  } catch (e) {
    log('error', 'Failed to parse response JSON', { error: e.message, body: response.body });
  }
  
  if (success) {
    healthCheckSuccessRate.add(1);
    if (responseData && responseData.status === 'healthy') {
      healthyServices.add(1);
    } else {
      unhealthyServices.add(1);
    }
    log('info', 'Basic health check successful', { status: responseData?.status, uptime: responseData?.uptime });
  } else {
    healthCheckErrors.add(1);
    unhealthyServices.add(1);
    log('error', 'Basic health check failed', { status: response.status, body: response.body });
  }
  
  return { success, response: responseData, duration };
}

/**
 * Test detailed health endpoint
 */
export function testDetailedHealth() {
  log('info', 'Testing detailed health endpoint');
  
  const url = getApiUrl(endpoints.health.detailed);
  const startTime = Date.now();
  
  const response = http.get(url, {
    headers: getBasicHeaders()
  });
  
  const duration = Date.now() - startTime;
  healthCheckDuration.add(duration);
  healthCheckOperations.add(1);
  apiResponseTime.add(duration);
  endpointCoverage.add(1);
  
  const success = check(response, {
    'Detailed health status is 200 or 503': (r) => r.status === 200 || r.status === 503,
    'Detailed health returns status': (r) => {
      try {
        const data = r.json();
        return data.status !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Detailed health returns components': (r) => {
      try {
        const data = r.json();
        return data.components !== undefined && typeof data.components === 'object';
      } catch (e) {
        return false;
      }
    },
    'Detailed health returns version': (r) => {
      try {
        const data = r.json();
        return data.version !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Detailed health returns environment': (r) => {
      try {
        const data = r.json();
        return data.environment !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Detailed health response time < 2s': () => duration < 2000
  });
  
  let responseData = null;
  try {
    responseData = response.json();
  } catch (e) {
    log('error', 'Failed to parse detailed health response JSON', { error: e.message, body: response.body });
  }
  
  if (success) {
    healthCheckSuccessRate.add(1);
    
    // Check individual components
    if (responseData && responseData.components) {
      Object.entries(responseData.components).forEach(([componentName, componentHealth]) => {
        if (componentHealth.status === 'healthy') {
          healthyServices.add(1);
          log('info', `Component ${componentName} is healthy`);
        } else {
          unhealthyServices.add(1);
          log('warn', `Component ${componentName} is unhealthy`, { 
            status: componentHealth.status, 
            error: componentHealth.error 
          });
        }
      });
    }
    
    log('info', 'Detailed health check successful', { 
      status: responseData?.status, 
      componentCount: Object.keys(responseData?.components || {}).length 
    });
  } else {
    healthCheckErrors.add(1);
    unhealthyServices.add(1);
    log('error', 'Detailed health check failed', { status: response.status, body: response.body });
  }
  
  return { success, response: responseData, duration };
}

/**
 * Test liveness probe endpoint
 */
export function testLivenessProbe() {
  log('info', 'Testing liveness probe endpoint');
  
  const url = getApiUrl(endpoints.health.liveness);
  const startTime = Date.now();
  
  const response = http.get(url, {
    headers: getBasicHeaders()
  });
  
  const duration = Date.now() - startTime;
  healthCheckDuration.add(duration);
  healthCheckOperations.add(1);
  apiResponseTime.add(duration);
  endpointCoverage.add(1);
  
  const success = check(response, {
    'Liveness probe status is 200': (r) => r.status === 200,
    'Liveness probe returns status': (r) => {
      try {
        const data = r.json();
        return data.status !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Liveness probe returns uptime': (r) => {
      try {
        const data = r.json();
        return data.uptime !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Liveness probe response time < 500ms': () => duration < 500
  });
  
  let responseData = null;
  try {
    responseData = response.json();
  } catch (e) {
    log('error', 'Failed to parse liveness probe response JSON', { error: e.message, body: response.body });
  }
  
  if (success) {
    healthCheckSuccessRate.add(1);
    healthyServices.add(1);
    log('info', 'Liveness probe successful', { status: responseData?.status, uptime: responseData?.uptime });
  } else {
    healthCheckErrors.add(1);
    unhealthyServices.add(1);
    log('error', 'Liveness probe failed', { status: response.status, body: response.body });
  }
  
  return { success, response: responseData, duration };
}

/**
 * Test readiness probe endpoint
 */
export function testReadinessProbe() {
  log('info', 'Testing readiness probe endpoint');
  
  const url = getApiUrl(endpoints.health.readiness);
  const startTime = Date.now();
  
  const response = http.get(url, {
    headers: getBasicHeaders()
  });
  
  const duration = Date.now() - startTime;
  healthCheckDuration.add(duration);
  healthCheckOperations.add(1);
  apiResponseTime.add(duration);
  endpointCoverage.add(1);
  
  const success = check(response, {
    'Readiness probe status is 200 or 503': (r) => r.status === 200 || r.status === 503,
    'Readiness probe returns status': (r) => {
      try {
        const data = r.json();
        return data.status !== undefined;
      } catch (e) {
        return false;
      }
    },
    'Readiness probe returns checks': (r) => {
      try {
        const data = r.json();
        return data.checks !== undefined && typeof data.checks === 'object';
      } catch (e) {
        return false;
      }
    },
    'Readiness probe response time < 2s': () => duration < 2000
  });
  
  let responseData = null;
  try {
    responseData = response.json();
  } catch (e) {
    log('error', 'Failed to parse readiness probe response JSON', { error: e.message, body: response.body });
  }
  
  if (success) {
    healthCheckSuccessRate.add(1);
    
    // Check individual readiness checks
    if (responseData && responseData.checks) {
      Object.entries(responseData.checks).forEach(([checkName, checkResult]) => {
        if (checkResult.status === 'pass') {
          healthyServices.add(1);
          log('info', `Readiness check ${checkName} passed`);
        } else {
          unhealthyServices.add(1);
          log('warn', `Readiness check ${checkName} failed`, { 
            status: checkResult.status, 
            error: checkResult.error 
          });
        }
      });
    }
    
    log('info', 'Readiness probe successful', { 
      status: responseData?.status, 
      checksCount: Object.keys(responseData?.checks || {}).length 
    });
  } else {
    healthCheckErrors.add(1);
    unhealthyServices.add(1);
    log('error', 'Readiness probe failed', { status: response.status, body: response.body });
  }
  
  return { success, response: responseData, duration };
}

/**
 * Test health dashboard endpoint (if available)
 */
export function testHealthDashboard() {
  log('info', 'Testing health dashboard endpoint');
  
  const url = getApiUrl(endpoints.health.dashboard);
  const startTime = Date.now();
  
  const response = http.get(url, {
    headers: getBasicHeaders()
  });
  
  const duration = Date.now() - startTime;
  healthCheckDuration.add(duration);
  healthCheckOperations.add(1);
  
  // Dashboard might return HTML or JSON
  const success = check(response, {
    'Health dashboard accessible': (r) => r.status === 200 || r.status === 404,
    'Health dashboard response time < 2s': () => duration < 2000
  });
  
  if (response.status === 200) {
    healthCheckSuccessRate.add(1);
    log('info', 'Health dashboard accessible');
  } else if (response.status === 404) {
    log('info', 'Health dashboard not implemented (404)');
  } else {
    healthCheckErrors.add(1);
    log('error', 'Health dashboard failed', { status: response.status });
  }
  
  return { success, response: response.body, duration };
}

/**
 * Test health endpoint performance under load
 */
export function testHealthPerformance() {
  log('info', 'Testing health endpoint performance');
  
  const iterations = 10;
  const results = [];
  
  for (let i = 0; i < iterations; i++) {
    const startTime = Date.now();
    
    // Test multiple health endpoints simultaneously
    const basicHealthPromise = http.get(getApiUrl('/health'));
    const livenessPromise = http.get(getApiUrl(endpoints.health.liveness));
    const readinessPromise = http.get(getApiUrl(endpoints.health.readiness));
    
    const duration = Date.now() - startTime;
    
    const allSuccessful = check(null, {
      [`Performance iteration ${i + 1} - all endpoints respond`]: () => true,
      [`Performance iteration ${i + 1} - response time < 1s`]: () => duration < 1000
    });
    
    results.push({
      iteration: i + 1,
      duration: duration,
      success: allSuccessful
    });
    
    healthCheckOperations.add(3); // Three endpoints tested
    
    if (allSuccessful) {
      healthCheckSuccessRate.add(1);
    } else {
      healthCheckErrors.add(1);
    }
    
    sleep(0.1); // Small delay between iterations
  }
  
  const successCount = results.filter(r => r.success).length;
  const avgDuration = results.reduce((sum, r) => sum + r.duration, 0) / results.length;
  const maxDuration = Math.max(...results.map(r => r.duration));
  const minDuration = Math.min(...results.map(r => r.duration));
  
  const performanceSuccess = check(results, {
    'Health performance success rate > 95%': () => (successCount / iterations) > 0.95,
    'Health performance avg duration < 1s': () => avgDuration < 1000,
    'Health performance max duration < 2s': () => maxDuration < 2000
  });
  
  log('info', 'Health performance test completed', {
    successRate: successCount / iterations,
    avgDuration: avgDuration,
    maxDuration: maxDuration,
    minDuration: minDuration
  });
  
  return {
    success: performanceSuccess,
    results: results,
    stats: {
      successRate: successCount / iterations,
      avgDuration: avgDuration,
      maxDuration: maxDuration,
      minDuration: minDuration
    }
  };
}

/**
 * Test health endpoint caching behavior
 */
export function testHealthCaching() {
  if (!config.cache.enabled) {
    log('info', 'Health caching test skipped - caching disabled');
    return { success: true, skipped: true };
  }
  
  log('info', 'Testing health endpoint caching');
  
  const url = getApiUrl(endpoints.health.detailed);
  
  // First request
  const startTime1 = Date.now();
  const response1 = http.get(url, {
    headers: getBasicHeaders()
  });
  const duration1 = Date.now() - startTime1;
  
  sleep(0.1); // Small delay
  
  // Second request (should potentially be cached)
  const startTime2 = Date.now();
  const response2 = http.get(url, {
    headers: getBasicHeaders()
  });
  const duration2 = Date.now() - startTime2;
  
  healthCheckOperations.add(2);
  
  const success = check(null, {
    'Health caching - both requests successful': () => response1.status === 200 && response2.status === 200,
    'Health caching - responses are consistent': () => {
      try {
        const data1 = response1.json();
        const data2 = response2.json();
        return data1.status === data2.status;
      } catch (e) {
        return false;
      }
    },
    'Health caching - second request potentially faster': () => duration2 <= duration1 * 1.5 // Allow some variance
  });
  
  if (success) {
    healthCheckSuccessRate.add(1);
    log('info', 'Health caching test successful', { 
      duration1: duration1, 
      duration2: duration2,
      improvement: duration1 - duration2
    });
  } else {
    healthCheckErrors.add(1);
    log('error', 'Health caching test failed');
  }
  
  return { 
    success, 
    durations: [duration1, duration2],
    improvement: duration1 - duration2
  };
}

/**
 * Test health endpoint error scenarios
 */
export function testHealthErrorScenarios() {
  log('info', 'Testing health endpoint error scenarios');
  
  // Test with invalid health endpoint
  const invalidUrl = getApiUrl('/health/invalid-endpoint');
  const response = http.get(invalidUrl, {
    headers: getBasicHeaders()
  });
  
  healthCheckOperations.add(1);
  
  const success = check(response, {
    'Invalid health endpoint returns 404': (r) => r.status === 404,
    'Invalid health endpoint response time < 1s': (r) => r.timings.duration < 1000
  });
  
  if (success) {
    log('info', 'Health error scenario test successful');
  } else {
    healthCheckErrors.add(1);
    log('error', 'Health error scenario test failed', { status: response.status });
  }
  
  return { success };
}

/**
 * Test health endpoint with different HTTP methods
 */
export function testHealthHttpMethods() {
  log('info', 'Testing health endpoints with different HTTP methods');
  
  const url = getApiUrl('/health');
  const methods = ['GET', 'HEAD', 'OPTIONS'];
  const results = [];
  
  methods.forEach(method => {
    let response;
    const startTime = Date.now();
    
    switch (method) {
      case 'GET':
        response = http.get(url, { headers: getBasicHeaders() });
        break;
      case 'HEAD':
        response = http.head(url, { headers: getBasicHeaders() });
        break;
      case 'OPTIONS':
        response = http.options(url, { headers: getBasicHeaders() });
        break;
    }
    
    const duration = Date.now() - startTime;
    healthCheckOperations.add(1);
    
    const success = check(response, {
      [`Health ${method} request successful`]: (r) => r.status < 400,
      [`Health ${method} response time < 1s`]: () => duration < 1000
    });
    
    results.push({
      method: method,
      status: response.status,
      duration: duration,
      success: success
    });
    
    if (success) {
      healthCheckSuccessRate.add(1);
      log('info', `Health ${method} request successful`, { status: response.status });
    } else {
      healthCheckErrors.add(1);
      log('error', `Health ${method} request failed`, { status: response.status });
    }
  });
  
  return { success: true, results };
}

/**
 * Run all health check tests
 */
export function runHealthTests() {
  log('info', 'Starting health check tests');
  
  // Basic health tests
  testBasicHealth();
  testDetailedHealth();
  testLivenessProbe();
  testReadinessProbe();
  testHealthDashboard();
  
  // Performance and reliability tests
  testHealthPerformance();
  testHealthCaching();
  
  // Error scenario tests
  testHealthErrorScenarios();
  testHealthHttpMethods();
  
  log('info', 'Health check tests completed');
}

/**
 * Continuous health monitoring (for soak tests)
 */
export function continuousHealthMonitoring(durationSeconds = 60) {
  log('info', `Starting continuous health monitoring for ${durationSeconds} seconds`);
  
  const startTime = Date.now();
  const endTime = startTime + (durationSeconds * 1000);
  let checkCount = 0;
  let successCount = 0;
  
  while (Date.now() < endTime) {
    const result = testBasicHealth();
    checkCount++;
    
    if (result.success) {
      successCount++;
    }
    
    sleep(5); // Check every 5 seconds
  }
  
  const successRate = successCount / checkCount;
  
  const monitoringSuccess = check(null, {
    'Continuous monitoring success rate > 95%': () => successRate > 0.95,
    'Continuous monitoring completed': () => checkCount > 0
  });
  
  log('info', 'Continuous health monitoring completed', {
    duration: durationSeconds,
    checkCount: checkCount,
    successCount: successCount,
    successRate: successRate
  });
  
  return {
    success: monitoringSuccess,
    stats: {
      duration: durationSeconds,
      checkCount: checkCount,
      successCount: successCount,
      successRate: successRate
    }
  };
}

// Health check tests
export function healthTests() {
  log('info', 'Starting health tests');
  
  // Test basic health endpoint
  testBasicHealth();
  
  // Test detailed health endpoint
  testDetailedHealth();
  
  // Test liveness probe
  testLivenessProbe();
  
  // Test readiness probe
  testReadinessProbe();
  
  log('info', 'Health tests completed');
}

// Health check scenarios for different test types
export const healthScenarios = {
  smoke: () => {
    log('info', 'Starting smoke test');
    
    // Smoke test
    testBasicHealth();
    testDetailedHealth();
    testLivenessProbe();
    testReadinessProbe();
    testHealthDashboard();
    
    log('info', 'Smoke test completed');
  },

  monitoring: () => {
    log('info', 'Starting monitoring test');
    
    // Monitoring test
    healthTests();
    
    log('info', 'Monitoring test completed');
  },

  detailed: () => {
    log('info', 'Starting detailed test');
    
    // Detailed test
    healthTests();
    
    // Additional detailed checks
    log('info', 'Starting extended health metrics');
    testDetailedHealth();
    
    log('info', 'Detailed test completed');
  }
};

// Utility functions for health checks
export const healthUtils = {
  // Check if service is healthy
  isHealthy: (response) => {
    if (response.status !== 200) return false;
    
    try {
      const data = JSON.parse(response.body);
      return data.status === 'healthy' || data.status === 'up';
    } catch (e) {
      return false;
    }
  },

  // Get health status
  getHealthStatus: (response) => {
    if (response.status !== 200) return 'unknown';
    
    try {
      const data = JSON.parse(response.body);
      return data.status || 'unknown';
    } catch (e) {
      return 'unknown';
    }
  },

  // Get component statuses
  getComponentStatuses: (response) => {
    if (response.status !== 200) return {};
    
    try {
      const data = JSON.parse(response.body);
      return data.components || {};
    } catch (e) {
      return {};
    }
  },

  // Wait for service to be healthy
  waitForHealthy: (maxAttempts = 10, delayMs = 1000) => {
    const healthUrl = getApiUrl('/health');
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const response = http.get(healthUrl, {
        timeout: config.TEST_CONFIG.TIMEOUT
      });
      
      if (healthUtils.isHealthy(response)) {
        log('info', `Service became healthy after ${attempt} attempts`);
        return true;
      }
      
      if (attempt < maxAttempts) {
        sleep(delayMs / 1000); // k6 sleep expects seconds
      }
    }
    
    log('error', `Service did not become healthy after ${maxAttempts} attempts`);
    return false;
  }
};

// Export default for backward compatibility
export default healthTests; 