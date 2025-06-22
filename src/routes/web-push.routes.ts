import { OpenAPIHono } from '@hono/zod-openapi';
import * as webPushController from '../controllers/web-push.controller';
import { authenticate as authMiddleware, adminOnly } from '../middlewares/auth';

const app = new OpenAPIHono();

// Public routes
app.get('/public-key', webPushController.getPublicKey);

// Protected routes
app.use('/*', authMiddleware);
app.post('/subscribe', webPushController.subscribe);
app.post('/unsubscribe', webPushController.unsubscribe);
app.post('/test', webPushController.sendTestNotification);

// Admin routes
app.post('/generate-keys', authMiddleware, adminOnly, webPushController.generateVapidKeys);

export default app; 