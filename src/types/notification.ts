/**
 * Notification channel types
 */
export enum NotificationChannelType {
  IN_APP = 'in-app',
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  WEBSOCKET = 'websocket'
}

/**
 * Notification type enum
 */
export enum NotificationType {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  SUCCESS = 'success'
}

/**
 * Notification status enum
 */
export enum NotificationStatus {
  UNREAD = 'unread',
  READ = 'read'
}

/**
 * Batch notification options interface
 */
export interface BatchNotificationOptions {
  userIds: string[];
  title: string;
  content: string;
  type: NotificationType | string;
  channels?: NotificationChannelType[];
  metadata?: Record<string, any>;
  tenantId?: string;
  templateId?: string;
  expiresAt?: Date;
} 