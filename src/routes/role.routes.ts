import { OpenAPIHono } from '@hono/zod-openapi';
import { roleRoutes } from '../controllers/role.controller';
import { authenticate } from '../middlewares/auth';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authenticate);

// Mount role routes
app.route('/', roleRoutes);

export default app; 