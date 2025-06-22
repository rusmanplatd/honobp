import { Hono } from 'hono';
import * as observabilityController from '../controllers/observability.controller';
import { permissionMiddleware } from '../middlewares/permission';

// Create router
const router = new Hono();

// Apply permission middleware to all routes except metrics and health
router.get('/metrics', observabilityController.getMetrics);
router.get('/health', observabilityController.getHealth);

// Protected routes
router.use('/observability/*', permissionMiddleware('observability:admin'));
router.use('/tracing/*', permissionMiddleware('observability:admin'));
router.use('/jobs/*', permissionMiddleware('observability:admin'));
router.use('/cache-dashboard', permissionMiddleware('observability:admin'));

// Observability routes
router.get('/observability/status', observabilityController.getObservabilityStatus);
router.get('/tracing/config', observabilityController.getTracingConfig);
router.get('/websocket/status', observabilityController.getWebSocketStatus);
router.post('/jobs/run', observabilityController.runJob);
router.get('/cache-dashboard', observabilityController.getCacheDashboard);

export default router; 