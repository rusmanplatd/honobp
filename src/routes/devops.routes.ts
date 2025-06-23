/**
 * DevOps Routes
 * 
 * API routes for CI/CD pipeline management, infrastructure operations,
 * deployment tracking, and DevOps metrics.
 */

import { Hono } from 'hono';
import { DevOpsController } from '../controllers/devops.controller';
import { authMiddleware } from '../middlewares/auth';
import { rbacMiddleware } from '../middlewares/rbac';
import { rateLimitMiddleware } from '../middlewares/rateLimit';
import { tenantMiddleware } from '../middlewares/tenant';

const devopsRoutes = new Hono();

// Apply middleware
devopsRoutes.use('*', authMiddleware);
devopsRoutes.use('*', tenantMiddleware);
devopsRoutes.use('*', rateLimitMiddleware({ max: 100, windowMs: 60000 }));

// Dashboard and metrics endpoints
devopsRoutes.get(
  '/dashboard',
  rbacMiddleware('devops:read'),
  DevOpsController.getDashboardData
);

devopsRoutes.get(
  '/metrics/dora',
  rbacMiddleware('devops:read'),
  DevOpsController.getDORAMetrics
);

// Pipeline management endpoints
devopsRoutes.post(
  '/pipelines',
  rbacMiddleware('devops:write'),
  DevOpsController.createPipeline
);

devopsRoutes.post(
  '/pipelines/:pipelineId/trigger',
  rbacMiddleware('devops:execute'),
  DevOpsController.triggerPipeline
);

devopsRoutes.get(
  '/pipelines/:pipelineId/metrics',
  rbacMiddleware('devops:read'),
  DevOpsController.getPipelineMetrics
);

devopsRoutes.get(
  '/pipelines/runs/:runId',
  rbacMiddleware('devops:read'),
  DevOpsController.getPipelineRunDetails
);

// Infrastructure as Code endpoints
devopsRoutes.post(
  '/infrastructure/templates',
  rbacMiddleware('devops:write'),
  DevOpsController.createInfrastructureTemplate
);

devopsRoutes.post(
  '/infrastructure/deploy',
  rbacMiddleware('devops:deploy'),
  DevOpsController.deployInfrastructure
);

devopsRoutes.get(
  '/infrastructure/stacks/:stackId',
  rbacMiddleware('devops:read'),
  DevOpsController.getStackStatus
);

devopsRoutes.put(
  '/infrastructure/stacks/:stackId',
  rbacMiddleware('devops:deploy'),
  DevOpsController.updateStack
);

devopsRoutes.delete(
  '/infrastructure/stacks/:stackId',
  rbacMiddleware('devops:deploy'),
  DevOpsController.destroyStack
);

// Deployment management endpoints
devopsRoutes.get(
  '/deployments/:deploymentId',
  rbacMiddleware('devops:read'),
  DevOpsController.getDeploymentStatus
);

devopsRoutes.post(
  '/deployments/:deploymentId/rollback',
  rbacMiddleware('devops:deploy'),
  DevOpsController.rollbackDeployment
);

devopsRoutes.get(
  '/deployments/:deploymentId/logs',
  rbacMiddleware('devops:read'),
  DevOpsController.getDeploymentLogs
);

// Environment management endpoints
devopsRoutes.get(
  '/environments/:environment',
  rbacMiddleware('devops:read'),
  DevOpsController.getEnvironmentStatus
);

export { devopsRoutes }; 