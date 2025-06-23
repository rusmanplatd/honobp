/**
 * System Metrics Routes
 * 
 * API routes for system performance monitoring and metrics
 */

import { Hono } from 'hono';
import * as systemMetricsController from '../controllers/system-metrics.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new Hono();

// Apply authentication to all routes
router.use('/*', authMiddleware);

// System overview metrics (requires admin permission)
router.get(
  '/',
  permissionMiddleware('system.metrics.view'),
  systemMetricsController.getSystemMetrics
);

// System health status (requires admin permission)
router.get(
  '/health',
  permissionMiddleware('system.health.view'),
  systemMetricsController.getSystemHealth
);

// Database performance metrics
router.get(
  '/database',
  permissionMiddleware('system.metrics.database'),
  systemMetricsController.getDatabaseMetrics
);

// WebSocket scaling metrics
router.get(
  '/websocket',
  permissionMiddleware('system.metrics.websocket'),
  systemMetricsController.getWebSocketMetrics
);

// Security monitoring metrics
router.get(
  '/security',
  permissionMiddleware('system.metrics.security'),
  systemMetricsController.getSecurityMetrics
);

// Job processing metrics
router.get(
  '/jobs',
  permissionMiddleware('system.metrics.jobs'),
  systemMetricsController.getJobMetrics
);

// System resource metrics
router.get(
  '/system',
  permissionMiddleware('system.metrics.resources'),
  systemMetricsController.getSystemResourceMetrics
);

// Performance insights
router.get(
  '/insights',
  permissionMiddleware('system.metrics.insights'),
  systemMetricsController.getPerformanceInsights
);

export default router; 