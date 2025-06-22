import { Hono } from 'hono';
import { userPreferencesRoutes } from '../controllers/user-preferences.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new Hono();

// Apply tenant middleware
app.use('*', tenantMiddleware);

// Apply auth middleware
app.use('*', authMiddleware);

// Mount user preferences routes
app.route('/', userPreferencesRoutes);

export default app; 