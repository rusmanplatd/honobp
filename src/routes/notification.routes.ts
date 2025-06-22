import { Hono } from 'hono';
import * as notificationController from '../controllers/notification.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { tenantMiddleware, requireTenantMiddleware } from '../middlewares/tenant';

const app = new Hono();

// Apply tenant middleware to all routes
app.use('/*', tenantMiddleware);

// User notification routes
app.use('/*', authMiddleware);

// Get user's notifications
app.get('/', notificationController.getUserNotifications);

// Get unread notification count
app.get('/unread-count', notificationController.getUnreadCount);

// Mark notification as read
app.put('/:id/read', notificationController.markAsRead);

// Mark all notifications as read
app.put('/mark-all-read', notificationController.markAllAsRead);

// Delete notification
app.delete('/:id', notificationController.deleteNotification);

// User notification preferences
app.get('/preferences', notificationController.getNotificationPreferences);
app.put('/preferences', notificationController.updateNotificationPreferences);

// Admin routes - require special permissions and tenant
app.use('/admin/*', permissionMiddleware('notifications:manage'));
app.use('/admin/*', requireTenantMiddleware);

// Send notification to user (admin only)
app.post('/admin/send/:userId', notificationController.sendNotification);

// Notification templates (admin only)
app.get('/admin/templates', notificationController.getNotificationTemplates);
app.post('/admin/templates', notificationController.createNotificationTemplate);

export default app; 