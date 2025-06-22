import { OpenAPIHono } from '@hono/zod-openapi';
import {  } from '../controllers/profile.controller';';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Mount profile routes
app.route('/', new OpenAPIHono()
);

export default app; 