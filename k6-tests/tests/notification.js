import http from 'k6/http';
import { check, group } from 'k6';
import { Rate, Counter } from 'k6/metrics';

const notificationErrors = new Rate('notification_errors');
const notificationSuccess = new Counter('notification_success');

export class NotificationTests {
  constructor(config, authHelper) {
    this.config = config;
    this.authHelper = authHelper;
  }

  getAllNotifications(token, params = {}) {
    const url = this.config.getApiUrl('/notifications');
    const response = http.get(url, {
      headers: this.config.getCommonHeaders(token),
      ...params,
    });

    const success = check(response, {
      'get notifications - status is 200': (r) => r.status === 200,
    });

    if (!success) notificationErrors.add(1);
    else notificationSuccess.add(1);
    return response;
  }

  sendBulkNotifications(token, params = {}) {
    // Placeholder for bulk notification sending
    const url = this.config.getApiUrl('/notifications/bulk');
    const payload = {
      notifications: this.config.generateTestData('notifications', { count: 10 }),
    };
    
    const response = http.post(url, JSON.stringify(payload), {
      headers: this.config.getCommonHeaders(token),
      ...params,
    });

    return response;
  }

  runNotificationScenario(data, params) {
    group('Notification Scenario', () => {
      this.getAllNotifications(data.testData.tokens.user, params);
    });
  }

  runAllNotificationTests(data, params) {
    group('All Notification Tests', () => {
      this.runNotificationScenario(data, params);
    });
  }
} 