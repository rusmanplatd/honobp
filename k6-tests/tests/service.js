import http from 'k6/http';
import { check, group } from 'k6';
import { Rate, Counter } from 'k6/metrics';

const serviceErrors = new Rate('service_errors');
const serviceSuccess = new Counter('service_success');

export class ServiceTests {
  constructor(config, authHelper) {
    this.config = config;
    this.authHelper = authHelper;
  }

  getAllServices(token, params = {}) {
    const url = this.config.getApiUrl('/services');
    const response = http.get(url, {
      headers: this.config.getCommonHeaders(token),
      ...params,
    });

    const success = check(response, {
      'get services - status is 200': (r) => r.status === 200,
    });

    if (!success) serviceErrors.add(1);
    else serviceSuccess.add(1);
    return response;
  }

  runServiceScenario(data, params) {
    group('Service Scenario', () => {
      this.getAllServices(data.testData.tokens.admin, params);
    });
  }

  runAllServiceTests(data, params) {
    group('All Service Tests', () => {
      this.runServiceScenario(data, params);
    });
  }
} 