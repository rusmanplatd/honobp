import { Hono } from 'hono';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import * as serviceController from '../controllers/service.controller';

const router = new Hono();

// Apply authentication and tenant middleware to all routes
router.use('/*', authMiddleware);
router.use('/*', tenantMiddleware);

// Get all services
router.get('/', serviceController.getServices);

// Get service categories
router.get('/categories', serviceController.getServiceCategories);

// Seed default services
router.post('/seed', serviceController.seedDefaultServices);

// Get service by ID
router.get('/:id', serviceController.getServiceById);

// Create new service
router.post('/', serviceController.createService);

// Update service
router.put('/:id', serviceController.updateService);

// Delete service
router.delete('/:id', serviceController.deleteService);

export default router; 