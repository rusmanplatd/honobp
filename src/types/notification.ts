/**
 * Notification channel types
 */
export enum NotificationChannelType {
  IN_APP = "in-app",
  EMAIL = "email",
  SMS = "sms",
  PUSH = "push",
  WEBSOCKET = "websocket",
}

/**
 * Notification type enum
 */
export enum NotificationType {
  INFO = "info",
  WARNING = "warning",
  ERROR = "error",
  SUCCESS = "success",
}

/**
 * Notification priority levels
 */
export enum NotificationPriority {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  URGENT = "urgent",
}

/**
 * Notification status enum
 */
export enum NotificationStatus {
  UNREAD = "unread",
  READ = "read",
  SNOOZED = "snoozed",
  ARCHIVED = "archived",
}

/**
 * Notification categories for better organization
 */
export enum NotificationCategory {
  SECURITY = "security",
  SYSTEM = "system",
  MARKETING = "marketing",
  SOCIAL = "social",
  UPDATES = "updates",
  REMINDERS = "reminders",
  ALERTS = "alerts",
  ANNOUNCEMENTS = "announcements",
}

/**
 * Notification delivery status
 */
export enum NotificationDeliveryStatus {
  PENDING = "pending",
  SCHEDULED = "scheduled",
  SENT = "sent",
  DELIVERED = "delivered",
  FAILED = "failed",
  CANCELLED = "cancelled",
}

/**
 * Digest frequency options
 */
export enum DigestFrequency {
  IMMEDIATE = "immediate",
  HOURLY = "hourly",
  DAILY = "daily",
  WEEKLY = "weekly",
  NEVER = "never",
}

/**
 * Rich notification content interface
 */
export interface NotificationRichContent {
  imageUrl?: string;
  thumbnailUrl?: string;
  actions?: NotificationAction[];
  customLayout?: string;
  attachments?: NotificationAttachment[];
}

/**
 * Notification action interface
 */
export interface NotificationAction {
  id: string;
  title: string;
  icon?: string;
  url?: string;
  action: "view" | "dismiss" | "archive" | "custom";
  style?: "primary" | "secondary" | "danger";
}

/**
 * Notification attachment interface
 */
export interface NotificationAttachment {
  id: string;
  type: "image" | "file" | "link";
  url: string;
  name: string;
  size?: number;
  mimeType?: string;
}

/**
 * Notification analytics interface
 */
export interface NotificationAnalytics {
  delivered: boolean;
  deliveredAt?: Date;
  opened: boolean;
  openedAt?: Date;
  clicked: boolean;
  clickedAt?: Date;
  actionTaken?: string;
  deviceInfo?: {
    platform: string;
    browser?: string;
    version?: string;
  };
}

/**
 * Notification scheduling options
 */
export interface NotificationScheduleOptions {
  scheduledFor: Date;
  timezone?: string;
  recurring?: {
    frequency: "daily" | "weekly" | "monthly";
    interval: number;
    endDate?: Date;
    daysOfWeek?: number[]; // 0-6, Sunday=0
  };
}

/**
 * Do Not Disturb settings
 */
export interface DoNotDisturbSettings {
  enabled: boolean;
  startTime: string; // HH:mm format
  endTime: string; // HH:mm format
  daysOfWeek: number[]; // 0-6, Sunday=0
  allowUrgent: boolean;
  allowedCategories?: NotificationCategory[];
}

/**
 * Notification digest settings
 */
export interface NotificationDigestSettings {
  enabled: boolean;
  frequency: DigestFrequency;
  categories: NotificationCategory[];
  maxItems: number;
  sendTime?: string; // HH:mm format for daily/weekly
  dayOfWeek?: number; // 0-6 for weekly
}

/**
 * Batch notification options interface
 */
export interface BatchNotificationOptions {
  userIds: string[];
  title: string;
  content: string;
  type: NotificationType | string;
  priority?: NotificationPriority;
  category?: NotificationCategory;
  channels?: NotificationChannelType[];
  metadata?: Record<string, any>;
  richContent?: NotificationRichContent;
  tenantId?: string;
  templateId?: string;
  expiresAt?: Date;
  scheduleOptions?: NotificationScheduleOptions;
}

/**
 * Notification preferences
 */
export interface NotificationPreferences {
  userId: string;
  tenantId?: string;
  channelPreferences: Record<
    NotificationChannelType,
    {
      enabled: boolean;
      soundEnabled: boolean;
      vibrationEnabled: boolean;
      customSound?: string;
    }
  >;
  categoryPreferences: Record<
    NotificationCategory,
    {
      enabled: boolean;
      channels: NotificationChannelType[];
      priority: NotificationPriority;
      digestSettings: NotificationDigestSettings;
    }
  >;
  doNotDisturb: DoNotDisturbSettings;
  globalDigest: NotificationDigestSettings;
}
