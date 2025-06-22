import { Hono } from 'hono';
import { userPreferencesRoutes } from '../controllers/user-preferences.controller';
import { authMiddleware } from '../middlewares/auth';

const app = new Hono();

// Apply auth middleware
app.use('*', authMiddleware);

// Mount user preferences routes
app.route('/', userPreferencesRoutes);

export default app; 