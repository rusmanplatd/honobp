/**
 * DevOps Controller
 * 
 * API endpoints for CI/CD pipeline management, infrastructure operations,
 * deployment tracking, and DevOps metrics.
 */

import type { Context } from 'hono';
import { z } from 'zod';
import { logger } from '../utils/observability';
import { devOpsAutomationSystem } from '../utils/devops-automation';
import { infrastructureAsCodeSystem } from '../utils/infrastructure-as-code';

// Schema definitions for OpenAPI documentation
export const doraMetricsSchema = z.object({
  deploymentFrequency: z.number(),
  leadTimeForChanges: z.number(),
  changeFailureRate: z.number(),
  timeToRestore: z.number(),
  period: z.string(),
});

export const pipelineSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['pending', 'running', 'success', 'failed']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const pipelineMetricsSchema = z.object({
  totalRuns: z.number().int(),
  successRate: z.number(),
  averageDuration: z.number(),
  lastRunStatus: z.string(),
});

export const infrastructureTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  template: z.string(),
  variables: z.record(z.any()).optional(),
});

export const stackSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['creating', 'active', 'updating', 'deleting', 'failed']),
  resources: z.array(z.any()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const deploymentSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'deploying', 'success', 'failed', 'rolled-back']),
  environment: z.string(),
  version: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  error: z.object({
    type: z.string(),
    code: z.string().optional(),
    details: z.record(z.any()).optional(),
  }).optional(),
});

export class DevOpsController {
  /**
   * Get DevOps dashboard data
   */
  static async getDashboardData(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      
      // Get pipeline metrics
      const pipelineMetrics = await devOpsAutomationSystem.getPipelineMetrics('main_pipeline');
      
      // Get environment status
      const environments = ['development', 'staging', 'production'];
      const environmentStatus = await Promise.all(
        environments.map(env => devOpsAutomationSystem.getEnvironmentStatus(env as any))
      );

      // Get recent deployments
      const recentDeployments = await devOpsAutomationSystem.getDeploymentStatus('latest');

      const dashboardData = {
        dora: pipelineMetrics.dora,
        pipelines: pipelineMetrics.recentRuns.slice(0, 10),
        environments: environmentStatus,
        deployments: [recentDeployments.deployment],
        trends: pipelineMetrics.trends,
        lastUpdated: new Date().toISOString()
      };

      logger.info('DevOps dashboard data retrieved', {
        tenantId,
        pipelineCount: dashboardData.pipelines.length,
        environmentCount: dashboardData.environments.length
      });

      return c.json({
        success: true,
        data: dashboardData
      });

    } catch (error) {
      logger.error('Failed to get DevOps dashboard data', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve dashboard data'
      }, 500);
    }
  }

  /**
   * Create CI/CD pipeline
   */
  static async createPipeline(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const body = await c.req.json();

      const { 
        name, 
        description, 
        repository, 
        stages, 
        configuration, 
        environments 
      } = body;

      // Validate required fields
      if (!name || !repository || !stages) {
        return c.json({
          success: false,
          error: 'Missing required fields: name, repository, stages'
        }, 400);
      }

      const pipelineId = await devOpsAutomationSystem.createPipeline({
        name,
        description,
        repository,
        stages,
        configuration: configuration || {
          parallelExecution: false,
          failFast: true,
          rollbackOnFailure: true,
          approvalRequired: {
            staging: false,
            production: true,
            approvers: []
          },
          notifications: {},
          secrets: {},
          variables: {}
        },
        environments: environments || ['staging', 'production']
      });

      logger.info('CI/CD pipeline created', {
        tenantId,
        userId,
        pipelineId,
        name
      });

      return c.json({
        success: true,
        data: { pipelineId }
      }, 201);

    } catch (error) {
      logger.error('Failed to create pipeline', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to create pipeline'
      }, 500);
    }
  }

  /**
   * Trigger pipeline execution
   */
  static async triggerPipeline(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const pipelineId = c.req.param('pipelineId');
      const body = await c.req.json();

      const { environment, variables, branch } = body;

      const runId = await devOpsAutomationSystem.triggerPipeline({
        pipelineId,
        trigger: {
          type: 'manual',
          user: userId,
          branch: branch || 'main'
        },
        environment: environment || 'staging',
        variables: variables || {}
      });

      logger.info('Pipeline execution triggered', {
        tenantId,
        userId,
        pipelineId,
        runId,
        environment
      });

      return c.json({
        success: true,
        data: { runId }
      });

    } catch (error) {
      logger.error('Failed to trigger pipeline', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to trigger pipeline'
      }, 500);
    }
  }

  /**
   * Get pipeline metrics
   */
  static async getPipelineMetrics(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const pipelineId = c.req.param('pipelineId');

      const metrics = await devOpsAutomationSystem.getPipelineMetrics(pipelineId);

      logger.info('Pipeline metrics retrieved', {
        tenantId,
        pipelineId,
        totalRuns: metrics.pipeline.metrics.totalRuns,
        successRate: metrics.pipeline.metrics.successRate
      });

      return c.json({
        success: true,
        data: metrics
      });

    } catch (error) {
      logger.error('Failed to get pipeline metrics', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve pipeline metrics'
      }, 500);
    }
  }

  /**
   * Create infrastructure template
   */
  static async createInfrastructureTemplate(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const body = await c.req.json();

      const {
        name,
        provider,
        version,
        content,
        variables,
        outputs,
        dependencies,
        metadata,
        validation
      } = body;

      // Validate required fields
      if (!name || !provider || !content) {
        return c.json({
          success: false,
          error: 'Missing required fields: name, provider, content'
        }, 400);
      }

      const templateId = await infrastructureAsCodeSystem.createTemplate({
        name,
        provider,
        version: version || '1.0.0',
        content,
        variables: variables || {},
        outputs: outputs || {},
        dependencies: dependencies || [],
        metadata: {
          description: metadata?.description || '',
          tags: metadata?.tags || [],
          maintainer: userId,
          documentation: metadata?.documentation || ''
        },
        validation: validation || {
          schema: {},
          tests: []
        }
      });

      logger.info('Infrastructure template created', {
        tenantId,
        userId,
        templateId,
        name,
        provider
      });

      return c.json({
        success: true,
        data: { templateId }
      }, 201);

    } catch (error) {
      logger.error('Failed to create infrastructure template', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to create infrastructure template'
      }, 500);
    }
  }

  /**
   * Deploy infrastructure stack
   */
  static async deployInfrastructure(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const body = await c.req.json();

      const {
        templateId,
        stackName,
        environment,
        variables,
        dryRun
      } = body;

      // Validate required fields
      if (!templateId || !stackName || !environment) {
        return c.json({
          success: false,
          error: 'Missing required fields: templateId, stackName, environment'
        }, 400);
      }

      const result = await infrastructureAsCodeSystem.deployStack({
        templateId,
        stackName,
        environment,
        variables: variables || {},
        dryRun: dryRun || false
      });

      logger.info('Infrastructure deployment initiated', {
        tenantId,
        userId,
        stackId: result.stackId,
        templateId,
        environment,
        dryRun
      });

      return c.json({
        success: true,
        data: result
      });

    } catch (error) {
      logger.error('Failed to deploy infrastructure', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to deploy infrastructure'
      }, 500);
    }
  }

  /**
   * Get infrastructure stack status
   */
  static async getStackStatus(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const stackId = c.req.param('stackId');

      const stack = await infrastructureAsCodeSystem.getStackStatus(stackId);

      logger.info('Infrastructure stack status retrieved', {
        tenantId,
        stackId,
        state: stack.state,
        resourceCount: stack.resources.length
      });

      return c.json({
        success: true,
        data: stack
      });

    } catch (error) {
      logger.error('Failed to get stack status', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve stack status'
      }, 500);
    }
  }

  /**
   * Update infrastructure stack
   */
  static async updateStack(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const stackId = c.req.param('stackId');
      const body = await c.req.json();

      const { variables } = body;

      if (!variables) {
        return c.json({
          success: false,
          error: 'Missing required field: variables'
        }, 400);
      }

      await infrastructureAsCodeSystem.updateStack(stackId, variables);

      logger.info('Infrastructure stack updated', {
        tenantId,
        userId,
        stackId
      });

      return c.json({
        success: true,
        message: 'Stack update initiated'
      });

    } catch (error) {
      logger.error('Failed to update stack', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to update stack'
      }, 500);
    }
  }

  /**
   * Destroy infrastructure stack
   */
  static async destroyStack(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const stackId = c.req.param('stackId');

      await infrastructureAsCodeSystem.destroyStack(stackId);

      logger.info('Infrastructure stack destruction initiated', {
        tenantId,
        userId,
        stackId
      });

      return c.json({
        success: true,
        message: 'Stack destruction initiated'
      });

    } catch (error) {
      logger.error('Failed to destroy stack', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to destroy stack'
      }, 500);
    }
  }

  /**
   * Get deployment status
   */
  static async getDeploymentStatus(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const deploymentId = c.req.param('deploymentId');

      const deployment = await devOpsAutomationSystem.getDeploymentStatus(deploymentId);

      logger.info('Deployment status retrieved', {
        tenantId,
        deploymentId,
        status: deployment.deployment.status
      });

      return c.json({
        success: true,
        data: deployment
      });

    } catch (error) {
      logger.error('Failed to get deployment status', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve deployment status'
      }, 500);
    }
  }

  /**
   * Rollback deployment
   */
  static async rollbackDeployment(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const userId = c.get('userId');
      const deploymentId = c.req.param('deploymentId');
      const body = await c.req.json();

      const { targetVersion } = body;

      const result = await devOpsAutomationSystem.rollbackDeployment(
        deploymentId,
        targetVersion
      );

      logger.info('Deployment rollback initiated', {
        tenantId,
        userId,
        originalDeploymentId: deploymentId,
        rollbackId: result.rollbackId,
        targetVersion
      });

      return c.json({
        success: true,
        data: result
      });

    } catch (error) {
      logger.error('Failed to rollback deployment', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to rollback deployment'
      }, 500);
    }
  }

  /**
   * Get environment status
   */
  static async getEnvironmentStatus(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const environment = c.req.param('environment');

      const status = await devOpsAutomationSystem.getEnvironmentStatus(environment as any);

      logger.info('Environment status retrieved', {
        tenantId,
        environment,
        status: status.status,
        deploymentCount: status.deployments.length
      });

      return c.json({
        success: true,
        data: status
      });

    } catch (error) {
      logger.error('Failed to get environment status', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve environment status'
      }, 500);
    }
  }

  /**
   * Get DORA metrics
   */
  static async getDORAMetrics(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const timeRange = c.req.query('timeRange') || '30d';

      // Get metrics for main pipeline (would be configurable)
      const metrics = await devOpsAutomationSystem.getPipelineMetrics('main_pipeline');

      const doraMetrics = {
        deploymentFrequency: metrics.dora.deploymentFrequency,
        leadTime: metrics.dora.leadTime,
        changeFailureRate: metrics.dora.changeFailureRate,
        mttr: metrics.dora.mttr,
        timeRange,
        calculatedAt: new Date().toISOString()
      };

      logger.info('DORA metrics retrieved', {
        tenantId,
        timeRange,
        deploymentFrequency: doraMetrics.deploymentFrequency,
        leadTime: doraMetrics.leadTime
      });

      return c.json({
        success: true,
        data: doraMetrics
      });

    } catch (error) {
      logger.error('Failed to get DORA metrics', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve DORA metrics'
      }, 500);
    }
  }

  /**
   * Get deployment logs
   */
  static async getDeploymentLogs(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const deploymentId = c.req.param('deploymentId');
      const limit = parseInt(c.req.query('limit') || '100');
      const offset = parseInt(c.req.query('offset') || '0');

      const deployment = await devOpsAutomationSystem.getDeploymentStatus(deploymentId);
      
      // Get logs with pagination
      const logs = deployment.logs.slice(offset, offset + limit);

      logger.info('Deployment logs retrieved', {
        tenantId,
        deploymentId,
        logCount: logs.length,
        limit,
        offset
      });

      return c.json({
        success: true,
        data: {
          logs,
          total: deployment.logs.length,
          limit,
          offset
        }
      });

    } catch (error) {
      logger.error('Failed to get deployment logs', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve deployment logs'
      }, 500);
    }
  }

  /**
   * Get pipeline run details
   */
  static async getPipelineRunDetails(c: Context) {
    try {
      const tenantId = c.get('tenantId');
      const runId = c.req.param('runId');

      // This would fetch from the devOpsAutomationSystem
      // For now, return mock data structure
      const runDetails = {
        id: runId,
        pipelineId: 'main_pipeline',
        status: 'running',
        stages: [
          {
            name: 'Source',
            status: 'success',
            startTime: new Date(Date.now() - 300000).toISOString(),
            endTime: new Date(Date.now() - 270000).toISOString(),
            duration: 30000,
            logs: ['Checking out source code...', 'Source checkout completed']
          },
          {
            name: 'Build',
            status: 'success', 
            startTime: new Date(Date.now() - 270000).toISOString(),
            endTime: new Date(Date.now() - 150000).toISOString(),
            duration: 120000,
            logs: ['Starting build...', 'Compiling...', 'Build completed successfully']
          },
          {
            name: 'Test',
            status: 'running',
            startTime: new Date(Date.now() - 150000).toISOString(),
            logs: ['Running unit tests...', 'Test progress: 75/100 tests completed']
          }
        ],
        startTime: new Date(Date.now() - 300000).toISOString(),
        trigger: {
          type: 'manual',
          user: c.get('userId'),
          branch: 'main'
        }
      };

      logger.info('Pipeline run details retrieved', {
        tenantId,
        runId,
        status: runDetails.status
      });

      return c.json({
        success: true,
        data: runDetails
      });

    } catch (error) {
      logger.error('Failed to get pipeline run details', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return c.json({
        success: false,
        error: 'Failed to retrieve pipeline run details'
      }, 500);
    }
  }
} 