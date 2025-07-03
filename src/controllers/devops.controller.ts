/**
 * DevOps Controller
 * 
 * API endpoints for CI/CD pipeline management, infrastructure operations,
 * deployment tracking, and DevOps metrics.
 */

import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { logger } from '../utils/observability';
import { devOpsAutomationSystem } from '../utils/devops-automation';
import { infrastructureAsCodeSystem } from '../utils/infrastructure-as-code';
import {
  doraMetricsSchema,
  pipelineSchema,
  pipelineMetricsSchema,
  infrastructureTemplateSchema,
  stackSchema,
  deploymentSchema,
  errorResponseSchema,
} from '../schemas/devops.schema';

/**
 * Get DevOps dashboard data
 */
export async function getDashboardData(c: Context) {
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
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve dashboard data' });
  }
}

/**
 * Create CI/CD pipeline
 */
export async function createPipeline(c: Context) {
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
      throw new HTTPException(400, { message: 'Missing required fields: name, repository, stages' });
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
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, { message: 'Failed to create pipeline' });
  }
}

/**
 * Trigger pipeline execution
 */
export async function triggerPipeline(c: Context) {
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
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to trigger pipeline' });
  }
}

/**
 * Get pipeline metrics
 */
export async function getPipelineMetrics(c: Context) {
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
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve pipeline metrics' });
  }
}

/**
 * Create infrastructure template
 */
export async function createInfrastructureTemplate(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const userId = c.get('userId');
    const body = await c.req.json();

    const {
      name,
      description,
      provider,
      template,
      variables,
      outputs
    } = body;

    // Validate required fields
    if (!name || !provider || !template) {
      throw new HTTPException(400, { message: 'Missing required fields: name, provider, template' });
    }

    const templateId = await infrastructureAsCodeSystem.createTemplate({
      name,
      description,
      provider,
      template,
      variables: variables || {},
      outputs: outputs || {}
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
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to create infrastructure template' });
  }
}

/**
 * Deploy infrastructure stack
 */
export async function deployInfrastructure(c: Context) {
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
      throw new HTTPException(400, { message: 'Missing required fields: templateId, stackName, environment' });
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
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to deploy infrastructure' });
  }
}

/**
 * Get stack status
 */
export async function getStackStatus(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const stackId = c.req.param('stackId');

    const status = await infrastructureAsCodeSystem.getStackStatus(stackId);

    logger.info('Stack status retrieved', {
      tenantId,
      stackId,
      status: status.status
    });

    return c.json({
      success: true,
      data: status
    });

  } catch (error) {
    logger.error('Failed to get stack status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve stack status' });
  }
}

/**
 * Update stack
 */
export async function updateStack(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const userId = c.get('userId');
    const stackId = c.req.param('stackId');
    const body = await c.req.json();

    const { variables, dryRun } = body;

    const result = await infrastructureAsCodeSystem.updateStack({
      stackId,
      variables: variables || {},
      dryRun: dryRun || false
    });

    logger.info('Stack update initiated', {
      tenantId,
      userId,
      stackId,
      dryRun
    });

    return c.json({
      success: true,
      data: result
    });

  } catch (error) {
    logger.error('Failed to update stack', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to update stack' });
  }
}

/**
 * Destroy stack
 */
export async function destroyStack(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const userId = c.get('userId');
    const stackId = c.req.param('stackId');

    const result = await infrastructureAsCodeSystem.destroyStack(stackId);

    logger.info('Stack destruction initiated', {
      tenantId,
      userId,
      stackId
    });

    return c.json({
      success: true,
      data: result
    });

  } catch (error) {
    logger.error('Failed to destroy stack', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to destroy stack' });
  }
}

/**
 * Get deployment status
 */
export async function getDeploymentStatus(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const deploymentId = c.req.param('deploymentId');

    const status = await devOpsAutomationSystem.getDeploymentStatus(deploymentId);

    logger.info('Deployment status retrieved', {
      tenantId,
      deploymentId,
      status: status.status
    });

    return c.json({
      success: true,
      data: status
    });

  } catch (error) {
    logger.error('Failed to get deployment status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve deployment status' });
  }
}

/**
 * Rollback deployment
 */
export async function rollbackDeployment(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const userId = c.get('userId');
    const deploymentId = c.req.param('deploymentId');
    const body = await c.req.json();

    const { version } = body;

    const result = await devOpsAutomationSystem.rollbackDeployment({
      deploymentId,
      targetVersion: version
    });

    logger.info('Deployment rollback initiated', {
      tenantId,
      userId,
      deploymentId,
      targetVersion: version
    });

    return c.json({
      success: true,
      data: result
    });

  } catch (error) {
    logger.error('Failed to rollback deployment', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to rollback deployment' });
  }
}

/**
 * Get environment status
 */
export async function getEnvironmentStatus(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const environment = c.req.param('environment');

    const status = await devOpsAutomationSystem.getEnvironmentStatus(environment);

    logger.info('Environment status retrieved', {
      tenantId,
      environment,
      status: status.status
    });

    return c.json({
      success: true,
      data: status
    });

  } catch (error) {
    logger.error('Failed to get environment status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve environment status' });
  }
}

/**
 * Get DORA metrics
 */
export async function getDORAMetrics(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const timeRange = c.req.query('timeRange') || '30d';

    const metrics = await devOpsAutomationSystem.getDORAMetrics({
      timeRange,
      tenantId
    });

    logger.info('DORA metrics retrieved', {
      tenantId,
      timeRange,
      deploymentFrequency: metrics.deploymentFrequency,
      leadTime: metrics.leadTime
    });

    return c.json({
      success: true,
      data: metrics
    });

  } catch (error) {
    logger.error('Failed to get DORA metrics', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve DORA metrics' });
  }
}

/**
 * Get deployment logs
 */
export async function getDeploymentLogs(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const deploymentId = c.req.param('deploymentId');
    const limit = parseInt(c.req.query('limit') || '100');
    const offset = parseInt(c.req.query('offset') || '0');

    const logs = await devOpsAutomationSystem.getDeploymentLogs({
      deploymentId,
      limit,
      offset
    });

    logger.info('Deployment logs retrieved', {
      tenantId,
      deploymentId,
      logCount: logs.length
    });

    return c.json({
      success: true,
      data: {
        logs,
        pagination: {
          limit,
          offset,
          total: logs.length
        }
      }
    });

  } catch (error) {
    logger.error('Failed to get deployment logs', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve deployment logs' });
  }
}

/**
 * Get pipeline run details
 */
export async function getPipelineRunDetails(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const runId = c.req.param('runId');

    const details = await devOpsAutomationSystem.getPipelineRunDetails(runId);

    logger.info('Pipeline run details retrieved', {
      tenantId,
      runId,
      status: details.status
    });

    return c.json({
      success: true,
      data: details
    });

  } catch (error) {
    logger.error('Failed to get pipeline run details', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    throw new HTTPException(500, { message: 'Failed to retrieve pipeline run details' });
  }
} 