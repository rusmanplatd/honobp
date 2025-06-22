import { OpenAPIHono } from '@hono/zod-openapi';
import { webauthnRoutes } from '../controllers/webauthn.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to most routes except public authentication
app.use('/authenticate/verify', tenantMiddleware);
app.use('/register/*', authMiddleware);
app.use('/credentials/*', authMiddleware);
app.use('/authenticate/options', authMiddleware);

// Mount WebAuthn routes
app.route('/', webauthnRoutes);

export default app; 