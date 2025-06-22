import { OpenAPIHono } from '@hono/zod-openapi';
import { userRoutes as controllerRoutes } from '../controllers/user.controller';
import { authenticate, hasPermission } from '../middlewares/auth';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authenticate);

// Apply permission middleware for specific routes
app.use('/bulk-create', hasPermission('users.create'));
app.use('/bulk-update', hasPermission('users.update'));
app.use('/bulk-delete', hasPermission('users.delete'));
app.use('/by-role', hasPermission('users.list'));

// Mount user routes
app.route('/', controllerRoutes);

export default app; 