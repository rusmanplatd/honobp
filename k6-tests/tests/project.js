import http from 'k6/http';
import { check, group } from 'k6';
import { Rate, Counter } from 'k6/metrics';

const projectErrors = new Rate('project_errors');
const projectSuccess = new Counter('project_success');

export class ProjectTests {
  constructor(config, authHelper) {
    this.config = config;
    this.authHelper = authHelper;
  }

  getAllProjects(token, params = {}) {
    const url = this.config.getApiUrl('/projects');
    const response = http.get(url, {
      headers: this.config.getCommonHeaders(token),
      ...params,
    });

    const success = check(response, {
      'get projects - status is 200': (r) => r.status === 200,
      'get projects - has data': (r) => r.json('data') !== undefined,
    });

    if (!success) projectErrors.add(1);
    else projectSuccess.add(1);

    return response;
  }

  createProject(projectData, token, params = {}) {
    const url = this.config.getApiUrl('/projects');
    const response = http.post(url, JSON.stringify(projectData), {
      headers: this.config.getCommonHeaders(token),
      ...params,
    });

    const success = check(response, {
      'create project - status is 201': (r) => r.status === 201,
      'create project - has data': (r) => r.json('data') !== undefined,
    });

    if (!success) projectErrors.add(1);
    else projectSuccess.add(1);

    return response;
  }

  runProjectScenario(data, params) {
    group('Project Scenario', () => {
      this.getAllProjects(data.testData.tokens.admin, params);
      
      const newProject = this.config.generateTestData('project');
      this.createProject(newProject, data.testData.tokens.admin, params);
    });
  }

  runAllProjectTests(data, params) {
    group('All Project Tests', () => {
      this.runProjectScenario(data, params);
    });
  }
} 