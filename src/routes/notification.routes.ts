import { Hono } from 'hono';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import * as notificationController from '../controllers/notification.controller';

// Create router
const notificationRouter = new Hono();

// Apply auth middleware to all routes
notificationRouter.use('*', authMiddleware);

// Apply tenant middleware to all routes
notificationRouter.use('*', tenantMiddleware);

// Get user's notifications
notificationRouter.get('/', notificationController.getUserNotifications);

// Get unread notification count
notificationRouter.get('/count', notificationController.getUnreadCount);

// Mark notification as read
notificationRouter.put('/:id/read', notificationController.markAsRead);

// Mark all notifications as read
notificationRouter.put('/read-all', notificationController.markAllAsRead);

// Delete notification
notificationRouter.delete('/:id', notificationController.deleteNotification);

// Get notification preferences
notificationRouter.get('/preferences', notificationController.getNotificationPreferences);

// Update notification preferences
notificationRouter.put('/preferences', notificationController.updateNotificationPreferences);

// Get notification templates (admin only)
notificationRouter.get('/templates', notificationController.getNotificationTemplates);

// Create notification (admin only)
notificationRouter.post('/', notificationController.sendNotification);

export default notificationRouter; 