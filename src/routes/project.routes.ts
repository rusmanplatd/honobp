import { Hono } from 'hono';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import * as projectController from '../controllers/project.controller';

const router = new Hono();

// Apply authentication and tenant middleware to all routes
router.use('/*', authMiddleware);
router.use('/*', tenantMiddleware);

// Get all projects
router.get('/', projectController.getProjects);

// Feature flag routes
router.get('/features/images/status', projectController.getProjectImagesFeatureStatus);
router.post('/features/images/toggle', projectController.toggleProjectImagesFeature);

// Get project by ID
router.get('/:id', projectController.getProjectById);

// Get services for a project
router.get('/:id/services', projectController.getProjectServices);

// Create new project
router.post('/', projectController.createProject);

// Update project
router.put('/:id', projectController.updateProject);

// Delete project
router.delete('/:id', projectController.deleteProject);

export default router; 