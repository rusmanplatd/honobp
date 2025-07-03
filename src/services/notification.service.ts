import { eq, and, desc, isNull, sql, or, gt, lt } from 'drizzle-orm';
import { db } from '../db';
import { 
  notifications, 
  notificationTemplates, 
  notificationChannels,
  notificationDeliveries,
  notificationPreferences,
  notificationWebsocketDevices,
  type Notification,
  type NotificationTemplate,
  type NotificationChannel as DbNotificationChannel,
  type NotificationDelivery,
  type NotificationPreference,
  type NotificationWebsocketDevice,
  type NewNotification,
  type NewNotificationTemplate,
  type NewNotificationChannel,
  type NewNotificationDelivery,
  type NewNotificationPreference,
  type NewNotificationWebsocketDevice,
  users,
  userTenants,
  userPermissions,
  permissions,
  userRoles,
  smsDevices
} from '../db/schema';
import { logger } from '../utils/observability';
import { sendEmail } from '../utils/email';
import { sendSMS } from '../utils/sms';
import { webSocketManager } from '../utils/websocket';
import * as webPushService from './web-push.service';
import { NotificationChannelType, NotificationType, BatchNotificationOptions } from '../types/notification';
import {env} from '../config/env';

export enum NotificationChannel {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in-app',
  WEBSOCKET = 'websocket'
}

export enum NotificationStatus {
  UNREAD = 'unread',
  READ = 'read'
}

export enum NotificationDeliveryStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed'
}

export interface CreateNotificationOptions {
  userId: string;
  tenantId?: string;
  templateId?: string;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface SendNotificationOptions {
  userId: string;
  tenantId?: string;
  templateId?: string;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface RenderTemplateOptions {
  templateId: string;
  data: Record<string, any>;
}

export interface BatchNotificationOptions {
  userIds: string[];
  tenantId?: string;
  templateId?: string;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface UserActivityFilter {
  lastActiveAfter?: Date;
  lastActiveBefore?: Date;
  hasLoggedInSince?: Date;
  hasNotLoggedInSince?: Date;
  tenantId?: string;
  withPermission?: string;
  withRole?: string;
}

// Initialize the notification service
logger.info('Notification service initialized');

// Intelligent notification delivery optimization
export class NotificationDeliveryOptimizer {
  private userEngagementProfiles: Map<string, UserEngagementProfile> = new Map();
  private deliveryStrategies: Map<string, DeliveryStrategy> = new Map();
  private channelPerformance: Map<string, ChannelPerformance> = new Map();

  constructor() {
    this.setupDeliveryStrategies();
    this.startPerformanceMonitoring();
  }

  private setupDeliveryStrategies(): void {
    // Immediate delivery for critical notifications
    this.deliveryStrategies.set('critical', {
      name: 'critical',
      priority: 1,
      channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL, NotificationChannel.SMS],
      retryPolicy: {
        maxAttempts: 5,
        backoffMultiplier: 1.5,
        initialDelay: 1000
      },
      fallbackChannels: [NotificationChannel.IN_APP],
      requiresDeliveryConfirmation: true
    });

    // Optimized delivery for standard notifications
    this.deliveryStrategies.set('standard', {
      name: 'standard',
      priority: 2,
      channels: [NotificationChannel.IN_APP, NotificationChannel.PUSH],
      retryPolicy: {
        maxAttempts: 3,
        backoffMultiplier: 2,
        initialDelay: 2000
      },
      fallbackChannels: [NotificationChannel.EMAIL],
      requiresDeliveryConfirmation: false
    });

    // Batch delivery for promotional content
    this.deliveryStrategies.set('promotional', {
      name: 'promotional',
      priority: 3,
      channels: [NotificationChannel.EMAIL],
      retryPolicy: {
        maxAttempts: 2,
        backoffMultiplier: 3,
        initialDelay: 5000
      },
      fallbackChannels: [],
      requiresDeliveryConfirmation: false
    });
  }

  async optimizeDelivery(
    notification: CreateNotificationOptions,
    userId: string
  ): Promise<OptimizedDeliveryPlan> {
    const userProfile = await this.getUserEngagementProfile(userId);
    const strategy = this.getDeliveryStrategy(notification.type);
    
    // Determine optimal channels based on user preferences and engagement
    const optimalChannels = await this.selectOptimalChannels(
      strategy.channels,
      userProfile,
      notification
    );

    // Calculate optimal timing
    const optimalTiming = await this.calculateOptimalTiming(userProfile, notification);

    // Create delivery plan
    const deliveryPlan: OptimizedDeliveryPlan = {
      channels: optimalChannels,
      timing: optimalTiming,
      strategy: strategy.name,
      priority: strategy.priority,
      retryPolicy: strategy.retryPolicy,
      fallbackChannels: strategy.fallbackChannels,
      estimatedDeliveryTime: this.estimateDeliveryTime(optimalChannels),
      personalization: await this.generatePersonalization(userProfile, notification)
    };

    return deliveryPlan;
  }

  private async getUserEngagementProfile(userId: string): Promise<UserEngagementProfile> {
    // Check cache first
    let profile = this.userEngagementProfiles.get(userId);
    
    if (!profile) {
      // Load from database or create new profile
      profile = await this.loadOrCreateEngagementProfile(userId);
      this.userEngagementProfiles.set(userId, profile);
    }

    return profile;
  }

  private async loadOrCreateEngagementProfile(userId: string): Promise<UserEngagementProfile> {
    try {
      // This would typically query the database for user engagement data
      // For now, return a default profile
      return {
        userId,
        preferredChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH],
        optimalDeliveryTimes: [9, 13, 18], // 9 AM, 1 PM, 6 PM
        timezone: 'UTC',
        engagementRates: {
          [NotificationChannel.EMAIL]: 0.15,
          [NotificationChannel.PUSH]: 0.25,
          [NotificationChannel.IN_APP]: 0.45,
          [NotificationChannel.SMS]: 0.35,
          [NotificationChannel.WEBSOCKET]: 0.8
        },
        categoryPreferences: {
          security: { enabled: true, urgency: 'high' },
          marketing: { enabled: false, urgency: 'low' },
          updates: { enabled: true, urgency: 'medium' },
          social: { enabled: true, urgency: 'low' }
        },
        lastEngagement: new Date(),
        totalNotifications: 0,
        engagedNotifications: 0,
        averageResponseTime: 300, // 5 minutes
        deviceInfo: {
          primaryDevice: 'mobile',
          pushTokens: [],
          supportedChannels: [NotificationChannel.PUSH, NotificationChannel.IN_APP]
        }
      };
    } catch (error) {
      logger.error('Failed to load engagement profile', { userId, error });
      throw error;
    }
  }

  private getDeliveryStrategy(notificationType: NotificationType | string): DeliveryStrategy {
    // Map notification types to delivery strategies
    if (notificationType === NotificationType.SECURITY || notificationType === 'security') {
      return this.deliveryStrategies.get('critical')!;
    }
    
    if (notificationType === 'marketing' || notificationType === 'promotional') {
      return this.deliveryStrategies.get('promotional')!;
    }
    
    return this.deliveryStrategies.get('standard')!;
  }

  private async selectOptimalChannels(
    availableChannels: NotificationChannel[],
    userProfile: UserEngagementProfile,
    notification: CreateNotificationOptions
  ): Promise<NotificationChannel[]> {
    const optimalChannels: NotificationChannel[] = [];
    
    // Sort channels by engagement rate
    const sortedChannels = availableChannels.sort((a, b) => {
      const rateA = userProfile.engagementRates[a] || 0;
      const rateB = userProfile.engagementRates[b] || 0;
      return rateB - rateA;
    });

    // Select top performing channels
    for (const channel of sortedChannels) {
      // Check if user has this channel enabled
      const categoryPref = userProfile.categoryPreferences[this.getNotificationCategory(notification.type)];
      if (categoryPref && categoryPref.enabled) {
        // Check channel performance
        const performance = this.channelPerformance.get(channel);
        if (!performance || performance.deliveryRate > 0.8) {
          optimalChannels.push(channel);
        }
      }
      
      // Limit to 3 channels for optimal performance
      if (optimalChannels.length >= 3) break;
    }

    return optimalChannels.length > 0 ? optimalChannels : [NotificationChannel.IN_APP];
  }

  private async calculateOptimalTiming(
    userProfile: UserEngagementProfile,
    notification: CreateNotificationOptions
  ): Promise<OptimalTiming> {
    const now = new Date();
    const userHour = this.getUserLocalHour(now, userProfile.timezone);
    
    // For urgent notifications, deliver immediately
    if (notification.type === NotificationType.SECURITY) {
      return {
        deliverAt: now,
        reason: 'urgent_notification',
        confidence: 1.0
      };
    }

    // Check if current time is optimal for user
    const isOptimalTime = userProfile.optimalDeliveryTimes.includes(userHour);
    
    if (isOptimalTime) {
      return {
        deliverAt: now,
        reason: 'optimal_user_time',
        confidence: 0.9
      };
    }

    // Find next optimal time
    const nextOptimalHour = this.findNextOptimalHour(userHour, userProfile.optimalDeliveryTimes);
    const nextOptimalTime = new Date(now);
    nextOptimalTime.setHours(nextOptimalHour, 0, 0, 0);
    
    // If next optimal time is tomorrow, adjust date
    if (nextOptimalHour <= userHour) {
      nextOptimalTime.setDate(nextOptimalTime.getDate() + 1);
    }

    return {
      deliverAt: nextOptimalTime,
      reason: 'scheduled_for_optimal_time',
      confidence: 0.7
    };
  }

  private getUserLocalHour(date: Date, timezone: string): number {
    try {
      return new Date(date.toLocaleString('en-US', { timeZone: timezone })).getHours();
    } catch {
      return date.getUTCHours();
    }
  }

  private findNextOptimalHour(currentHour: number, optimalHours: number[]): number {
    const nextHours = optimalHours.filter(hour => hour > currentHour);
    return nextHours.length > 0 ? Math.min(...nextHours) : Math.min(...optimalHours);
  }

  private getNotificationCategory(type: NotificationType | string): string {
    const categoryMap: Record<string, string> = {
      [NotificationType.SECURITY]: 'security',
      [NotificationType.INFO]: 'updates',
      [NotificationType.WARNING]: 'updates',
      [NotificationType.ERROR]: 'security',
      [NotificationType.SUCCESS]: 'updates'
    };
    
    return categoryMap[type] || 'updates';
  }

  private estimateDeliveryTime(channels: NotificationChannel[]): number {
    // Estimate delivery time based on channels (in milliseconds)
    const channelTimes: Record<NotificationChannel, number> = {
      [NotificationChannel.IN_APP]: 100,
      [NotificationChannel.WEBSOCKET]: 200,
      [NotificationChannel.PUSH]: 2000,
      [NotificationChannel.EMAIL]: 5000,
      [NotificationChannel.SMS]: 3000
    };

    return Math.max(...channels.map(channel => channelTimes[channel] || 1000));
  }

  private async generatePersonalization(
    userProfile: UserEngagementProfile,
    notification: CreateNotificationOptions
  ): Promise<NotificationPersonalization> {
    return {
      greeting: this.getPersonalizedGreeting(userProfile),
      tone: this.getOptimalTone(userProfile),
      contentOptimization: {
        preferredLength: userProfile.deviceInfo.primaryDevice === 'mobile' ? 'short' : 'medium',
        includeImages: userProfile.deviceInfo.primaryDevice !== 'sms',
        includeActions: true
      },
      deliveryOptimization: {
        batchWithOthers: notification.type !== NotificationType.SECURITY,
        respectQuietHours: true,
        adaptToUserActivity: true
      }
    };
  }

  private getPersonalizedGreeting(userProfile: UserEngagementProfile): string {
    const hour = this.getUserLocalHour(new Date(), userProfile.timezone);
    
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  private getOptimalTone(userProfile: UserEngagementProfile): 'formal' | 'casual' | 'friendly' {
    // This could be based on user preferences or engagement patterns
    // For now, return a default
    return 'friendly';
  }

  async recordDeliveryResult(
    userId: string,
    channel: NotificationChannel,
    success: boolean,
    responseTime?: number
  ): Promise<void> {
    // Update user engagement profile
    const profile = await this.getUserEngagementProfile(userId);
    profile.totalNotifications++;
    
    if (success) {
      profile.engagedNotifications++;
      if (responseTime) {
        profile.averageResponseTime = (profile.averageResponseTime + responseTime) / 2;
      }
    }

    // Update engagement rate
    const currentRate = profile.engagementRates[channel] || 0;
    const newRate = (currentRate * 0.9) + (success ? 0.1 : 0); // Weighted average
    profile.engagementRates[channel] = newRate;

    profile.lastEngagement = new Date();
    
    // Update channel performance
    const performance = this.channelPerformance.get(channel) || {
      totalDeliveries: 0,
      successfulDeliveries: 0,
      deliveryRate: 0,
      averageResponseTime: 0,
      lastUpdated: new Date()
    };

    performance.totalDeliveries++;
    if (success) {
      performance.successfulDeliveries++;
    }
    performance.deliveryRate = performance.successfulDeliveries / performance.totalDeliveries;
    performance.lastUpdated = new Date();

    this.channelPerformance.set(channel, performance);
  }

  private startPerformanceMonitoring(): void {
    // Monitor and optimize delivery performance every hour
    setInterval(async () => {
      try {
        await this.optimizeChannelPerformance();
        await this.cleanupOldProfiles();
      } catch (error) {
        logger.error('Performance monitoring failed', { error });
      }
    }, 60 * 60 * 1000); // Every hour
  }

  private async optimizeChannelPerformance(): Promise<void> {
    // Analyze channel performance and adjust strategies
    for (const [channel, performance] of this.channelPerformance) {
      if (performance.deliveryRate < 0.5) {
        logger.warn('Poor channel performance detected', {
          channel,
          deliveryRate: performance.deliveryRate,
          totalDeliveries: performance.totalDeliveries
        });
        
        // Could trigger alerts or automatic strategy adjustments
      }
    }
  }

  private async cleanupOldProfiles(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30); // 30 days ago

    for (const [userId, profile] of this.userEngagementProfiles) {
      if (profile.lastEngagement < cutoffDate) {
        this.userEngagementProfiles.delete(userId);
      }
    }
  }

  getPerformanceMetrics(): DeliveryPerformanceMetrics {
    const totalChannels = this.channelPerformance.size;
    let totalDeliveries = 0;
    let totalSuccessful = 0;
    let avgResponseTime = 0;

    for (const performance of this.channelPerformance.values()) {
      totalDeliveries += performance.totalDeliveries;
      totalSuccessful += performance.successfulDeliveries;
      avgResponseTime += performance.averageResponseTime;
    }

    return {
      overallDeliveryRate: totalDeliveries > 0 ? totalSuccessful / totalDeliveries : 0,
      totalDeliveries,
      averageResponseTime: totalChannels > 0 ? avgResponseTime / totalChannels : 0,
      activeUserProfiles: this.userEngagementProfiles.size,
      channelPerformance: Object.fromEntries(this.channelPerformance),
      lastUpdated: new Date()
    };
  }
}

// Enhanced notification template system
export class NotificationTemplateEngine {
  private templates: Map<string, NotificationTemplate> = new Map();
  private templateCache: Map<string, RenderedTemplate> = new Map();
  private variableResolvers: Map<string, VariableResolver> = new Map();

  constructor() {
    this.setupDefaultTemplates();
    this.setupVariableResolvers();
  }

  private setupDefaultTemplates(): void {
    // Security notification templates
    this.registerTemplate({
      id: 'security_login_new_device',
      name: 'New Device Login',
      category: 'security',
      channels: [NotificationChannel.EMAIL, NotificationChannel.PUSH],
      subject: 'New device login detected',
      content: {
        text: 'We detected a login from a new device: {{device.name}} from {{location}}. If this wasn\'t you, please secure your account immediately.',
        html: '<p>We detected a login from a new device: <strong>{{device.name}}</strong> from <strong>{{location}}</strong>.</p><p>If this wasn\'t you, please <a href="{{secureAccountUrl}}">secure your account</a> immediately.</p>',
        push: 'New login from {{device.name}} in {{location}}'
      },
      variables: ['device.name', 'location', 'secureAccountUrl', 'timestamp'],
      metadata: {
        priority: 'high',
        category: 'security',
        requiresAction: true
      }
    });

    // Welcome notification template
    this.registerTemplate({
      id: 'user_welcome',
      name: 'Welcome New User',
      category: 'onboarding',
      channels: [NotificationChannel.EMAIL, NotificationChannel.IN_APP],
      subject: 'Welcome to {{appName}}!',
      content: {
        text: 'Welcome to {{appName}}, {{user.name}}! We\'re excited to have you on board. Get started by exploring your dashboard.',
        html: '<h1>Welcome to {{appName}}, {{user.name}}!</h1><p>We\'re excited to have you on board. <a href="{{dashboardUrl}}">Get started</a> by exploring your dashboard.</p>',
        push: 'Welcome to {{appName}}! Start exploring your dashboard.'
      },
      variables: ['appName', 'user.name', 'dashboardUrl'],
      metadata: {
        priority: 'medium',
        category: 'onboarding',
        requiresAction: false
      }
    });
  }

  private setupVariableResolvers(): void {
    // User information resolver
    this.variableResolvers.set('user', async (context: TemplateContext) => {
      // This would typically fetch user data from the database
      return {
        name: context.user?.name || 'User',
        email: context.user?.email || '',
        id: context.user?.id || ''
      };
    });

    // Device information resolver
    this.variableResolvers.set('device', async (context: TemplateContext) => {
      return {
        name: context.device?.name || 'Unknown Device',
        type: context.device?.type || 'unknown',
        browser: context.device?.browser || 'Unknown Browser'
      };
    });

    // Application information resolver
    this.variableResolvers.set('app', async () => {
      return {
        name: env.APP_NAME,
        url: env.APP_URL,
        version: env.APP_VERSION
      };
    });

    // Location resolver
    this.variableResolvers.set('location', async (context: TemplateContext) => {
      return context.location || 'Unknown Location';
    });

    // URL resolver
    this.variableResolvers.set('urls', async () => {
      return {
        dashboard: `${env.APP_URL}/dashboard`,
        profile: `${env.APP_URL}/profile`,
        settings: `${env.APP_URL}/settings`,
        secureAccount: `${env.APP_URL}/security`
      };
    });
  }

  registerTemplate(template: NotificationTemplateDefinition): void {
    this.templates.set(template.id, {
      ...template,
      createdAt: new Date(),
      updatedAt: new Date()
    } as NotificationTemplate);
  }

  async renderTemplate(
    templateId: string,
    context: TemplateContext,
    channel: NotificationChannel
  ): Promise<RenderedTemplate> {
    const cacheKey = `${templateId}:${channel}:${JSON.stringify(context)}`;
    
    // Check cache first
    const cached = this.templateCache.get(cacheKey);
    if (cached && this.isCacheValid(cached)) {
      return cached;
    }

    const template = this.templates.get(templateId);
    if (!template) {
      throw new Error(`Template not found: ${templateId}`);
    }

    // Resolve all variables
    const resolvedContext = await this.resolveVariables(context);
    
    // Render content for the specific channel
    const content = this.renderContent(template, resolvedContext, channel);
    
    const rendered: RenderedTemplate = {
      templateId,
      channel,
      subject: this.interpolateString(template.subject, resolvedContext),
      content,
      metadata: template.metadata,
      renderedAt: new Date(),
      context: resolvedContext
    };

    // Cache the rendered template
    this.templateCache.set(cacheKey, rendered);
    
    return rendered;
  }

  private async resolveVariables(context: TemplateContext): Promise<Record<string, any>> {
    const resolved: Record<string, any> = { ...context };

    for (const [key, resolver] of this.variableResolvers) {
      try {
        resolved[key] = await resolver(context);
      } catch (error) {
        logger.warn('Variable resolution failed', { key, error });
        resolved[key] = `[${key}]`; // Fallback value
      }
    }

    return resolved;
  }

  private renderContent(
    template: NotificationTemplate,
    context: Record<string, any>,
    channel: NotificationChannel
  ): string {
    let content = '';

    switch (channel) {
      case NotificationChannel.EMAIL:
        content = template.content.html || template.content.text;
        break;
      case NotificationChannel.PUSH:
        content = template.content.push || template.content.text;
        break;
      case NotificationChannel.SMS:
        content = template.content.sms || template.content.text;
        break;
      default:
        content = template.content.text;
    }

    return this.interpolateString(content, context);
  }

  private interpolateString(template: string, context: Record<string, any>): string {
    return template.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
      const value = this.getNestedValue(context, path.trim());
      return value !== undefined ? String(value) : match;
    });
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private isCacheValid(cached: RenderedTemplate): boolean {
    const maxAge = 5 * 60 * 1000; // 5 minutes
    return Date.now() - cached.renderedAt.getTime() < maxAge;
  }

  getTemplateUsageStats(): TemplateUsageStats {
    const stats: TemplateUsageStats = {
      totalTemplates: this.templates.size,
      cacheSize: this.templateCache.size,
      templateUsage: new Map(),
      lastUpdated: new Date()
    };

    // This would typically be tracked in a more sophisticated way
    return stats;
  }
}

// Enhanced interfaces for the new features
interface UserEngagementProfile {
  userId: string;
  preferredChannels: NotificationChannel[];
  optimalDeliveryTimes: number[]; // Hours in user's timezone
  timezone: string;
  engagementRates: Record<NotificationChannel, number>;
  categoryPreferences: Record<string, { enabled: boolean; urgency: string }>;
  lastEngagement: Date;
  totalNotifications: number;
  engagedNotifications: number;
  averageResponseTime: number; // in seconds
  deviceInfo: {
    primaryDevice: 'mobile' | 'desktop' | 'tablet';
    pushTokens: string[];
    supportedChannels: NotificationChannel[];
  };
}

interface DeliveryStrategy {
  name: string;
  priority: number;
  channels: NotificationChannel[];
  retryPolicy: {
    maxAttempts: number;
    backoffMultiplier: number;
    initialDelay: number;
  };
  fallbackChannels: NotificationChannel[];
  requiresDeliveryConfirmation: boolean;
}

interface OptimizedDeliveryPlan {
  channels: NotificationChannel[];
  timing: OptimalTiming;
  strategy: string;
  priority: number;
  retryPolicy: DeliveryStrategy['retryPolicy'];
  fallbackChannels: NotificationChannel[];
  estimatedDeliveryTime: number;
  personalization: NotificationPersonalization;
}

interface OptimalTiming {
  deliverAt: Date;
  reason: string;
  confidence: number;
}

interface NotificationPersonalization {
  greeting: string;
  tone: 'formal' | 'casual' | 'friendly';
  contentOptimization: {
    preferredLength: 'short' | 'medium' | 'long';
    includeImages: boolean;
    includeActions: boolean;
  };
  deliveryOptimization: {
    batchWithOthers: boolean;
    respectQuietHours: boolean;
    adaptToUserActivity: boolean;
  };
}

interface ChannelPerformance {
  totalDeliveries: number;
  successfulDeliveries: number;
  deliveryRate: number;
  averageResponseTime: number;
  lastUpdated: Date;
}

interface DeliveryPerformanceMetrics {
  overallDeliveryRate: number;
  totalDeliveries: number;
  averageResponseTime: number;
  activeUserProfiles: number;
  channelPerformance: Record<string, ChannelPerformance>;
  lastUpdated: Date;
}

interface NotificationTemplateDefinition {
  id: string;
  name: string;
  category: string;
  channels: NotificationChannel[];
  subject: string;
  content: {
    text: string;
    html?: string;
    push?: string;
    sms?: string;
  };
  variables: string[];
  metadata: {
    priority: 'low' | 'medium' | 'high';
    category: string;
    requiresAction: boolean;
  };
}

interface TemplateContext {
  user?: {
    id: string;
    name: string;
    email: string;
  };
  device?: {
    name: string;
    type: string;
    browser: string;
  };
  location?: string;
  [key: string]: any;
}

interface RenderedTemplate {
  templateId: string;
  channel: NotificationChannel;
  subject: string;
  content: string;
  metadata: NotificationTemplateDefinition['metadata'];
  renderedAt: Date;
  context: Record<string, any>;
}

interface VariableResolver {
  (context: TemplateContext): Promise<any>;
}

interface TemplateUsageStats {
  totalTemplates: number;
  cacheSize: number;
  templateUsage: Map<string, number>;
  lastUpdated: Date;
}

// Export enhanced notification services
export const deliveryOptimizer = new NotificationDeliveryOptimizer();
export const templateEngine = new NotificationTemplateEngine();

/**
 * Create a notification for a user
 * 
 * @param userId User ID
 * @param title Notification title
 * @param message Notification message
 * @param type Notification type (info, warning, error, success)
 * @param data Additional data
 * @param sendPush Whether to send a push notification
 * @returns The created notification
 */
export async function createNotification(
  userId: string,
  title: string,
  message: string,
  type: NotificationType | string = NotificationType.INFO,
  data: Record<string, any> = {},
  sendPush: boolean = true
): Promise<string | null> {
  try {
    const [result] = await db.insert(notifications)
      .values({
        userId,
        title,
        content: message,
        message,
        type,
        status: 'unread',
        isRead: false,
        data,
        createdAt: new Date()
      })
      .returning({ id: notifications.id });
    
    const notificationId = result?.id;
    
    if (sendPush && notificationId) {
      try {
        await webPushService.sendNotificationToUser(userId, {
          title,
          body: message,
          data: {
            ...data,
            type
          }
        });
      } catch (error) {
        logger.error('Failed to send push notification', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId,
          notificationId
        });
      }
    }
    
    return notificationId || null;
  } catch (error) {
    logger.error('Failed to create notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return null;
  }
}




/**
 * Mark a notification as read
 * 
 * @param notificationId Notification ID
 * @param userId User ID
 * @returns Whether the operation was successful
 */
export async function markNotificationRead(notificationId: string, userId: string): Promise<boolean> {
  try {
    await db.update(notifications)
      .set({ 
        isRead: true, 
        status: 'read',
        readAt: new Date(),
        updatedAt: new Date()
      })
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId)
      ));
    
    return true;
  } catch (error) {
    logger.error('Failed to mark notification as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
      notificationId,
      userId
    });
    return false;
  }
}

/**
 * Mark all notifications as read for a user
 * 
 * @param userId User ID
 * @returns Number of notifications marked as read
 */
export async function markAllNotificationsRead(userId: string): Promise<boolean> {
  try {
    await db.update(notifications)
      .set({ 
        isRead: true, 
        status: 'read',
        readAt: new Date(),
        updatedAt: new Date()
      })
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false)
      ));
    
    return true;
  } catch (error) {
    logger.error('Failed to mark all notifications as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}



/**
 * Delete all notifications for a user
 * 
 * @param userId User ID
 * @returns Number of notifications deleted
 */
export async function deleteAllNotifications(userId: string): Promise<number> {
  try {
    const result = await db
      .delete(notifications)
      .where(eq(notifications.userId, userId));

    return result.rowCount || 0;
  } catch (error) {
    logger.error('Failed to delete all notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return 0;
  }
}

/**
 * Create bulk notifications for multiple users
 */
export async function createBulkNotifications(
  userIds: string[],
  title: string,
  message: string,
  type: NotificationType | string = NotificationType.INFO,
  data: Record<string, any> = {},
  sendPush: boolean = true
): Promise<number> {
  try {
    if (userIds.length === 0) {
      return 0;
    }

    // Create notifications in database
    const now = new Date();
    
    // Process in smaller batches to avoid potential issues
    const batchSize = 50;
    let successCount = 0;
    
    for (let i = 0; i < userIds.length; i += batchSize) {
      const batch = userIds.slice(i, i + batchSize);
      const values = batch.map(userId => ({
        userId,
        title,
        content: message,
        message,
        type,
        status: 'unread',
        isRead: false,
        data,
        createdAt: now,
      }));
      
      try {
        await db.insert(notifications).values(values);
        successCount += batch.length;
      } catch (error) {
        logger.error('Failed to insert notification batch', {
          error: error instanceof Error ? error.message : 'Unknown error',
          batchIndex: i,
          batchSize: batch.length
        });
      }
    }

    // Send push notifications if enabled
    if (sendPush) {
      for (const userId of userIds) {
        try {
          await webPushService.sendNotificationToUser(userId, {
            title,
            body: message,
            data: {
              ...data,
              type
            }
          });
        } catch (error) {
          logger.error('Failed to send push notification', {
            error: error instanceof Error ? error.message : 'Unknown error',
            userId
          });
        }
      }
    }

    return successCount;
  } catch (error) {
    logger.error('Failed to create bulk notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userCount: userIds.length
    });
    return 0;
  }
}

/**
 * Send a notification through multiple channels
 */
export async function sendNotification(options: SendNotificationOptions): Promise<boolean> {
  try {
    // Create in-app notification record
    const notification = await createNotification(options.userId, options.title, options.content, options.type as NotificationType, options.metadata || {}, options.channels?.includes(NotificationChannel.PUSH) || false);
    
    if (!notification) {
      return false;
    }

    // Determine which channels to use
    const channels = options.channels || [NotificationChannel.IN_APP];
    
    // Get user's notification preferences
    const preferences = await getUserNotificationPreferences(options.userId, options.tenantId);
    
    // Send through each channel
    const deliveryPromises = channels.map(async (channel) => {
      // Check if user has enabled this channel
      const isChannelEnabled = isChannelEnabledForUser(preferences, channel);
      
      if (!isChannelEnabled) {
        return null;
      }

      // Create delivery record
      const deliveryResult = await db.insert(notificationDeliveries).values({
        notificationId: notification.id,
        channel: channel.toString(),
        status: NotificationDeliveryStatus.PENDING,
      }).returning();
      
      const delivery = deliveryResult[0];
      if (!delivery) {
        logger.error('Failed to create delivery record', {
          notificationId: notification.id,
          channel,
        });
        return false;
      }
      
      // Send through the appropriate channel
      let success = false;
      
      try {
        switch (channel) {
          case NotificationChannel.EMAIL:
            success = await sendEmailNotification(options.userId, options.title, options.content);
            break;
          case NotificationChannel.SMS:
            success = await sendSMSNotification(options.userId, options.content);
            break;
          case NotificationChannel.PUSH:
            success = await sendPushNotification(options.userId, options.title, options.content);
            break;
          case NotificationChannel.WEBSOCKET:
            success = sendWebSocketNotification(options.userId, notification);
            break;
          case NotificationChannel.IN_APP:
            // Already created the in-app notification
            success = true;
            break;
        }
        
        // Update delivery status
        await db.update(notificationDeliveries)
          .set({ 
            status: success ? NotificationDeliveryStatus.SENT : NotificationDeliveryStatus.FAILED,
            sentAt: new Date(),
            error: success ? null : 'Failed to send notification'
          })
          .where(eq(notificationDeliveries.id, delivery.id));
        
        return success;
      } catch (error) {
        // Update delivery status with error
        await db.update(notificationDeliveries)
          .set({ 
            status: NotificationDeliveryStatus.FAILED,
            error: error instanceof Error ? error.message : 'Unknown error'
          })
          .where(eq(notificationDeliveries.id, delivery.id));
        
        return false;
      }
    });
    
    const results = await Promise.all(deliveryPromises);
    
    // Return true if at least one channel was successful
    return results.some(result => result === true);
  } catch (error) {
    logger.error('Failed to send notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId: options.userId,
    });
    return false;
  }
}

/**
 * Get user's notification preferences
 */
export async function getUserNotificationPreferences(userId: string, tenantId?: string): Promise<NotificationPreference[]> {
  try {
    let query;
    
    if (tenantId !== undefined) {
      query = await db
        .select()
        .from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.userId, userId),
            or(
              eq(notificationPreferences.tenantId, tenantId),
              isNull(notificationPreferences.tenantId)
            )
          )
        );
    } else {
      query = await db
        .select()
        .from(notificationPreferences)
        .where(eq(notificationPreferences.userId, userId));
    }
    
    return query;
  } catch (error) {
    logger.error('Error getting user notification preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId
    });
    return [];
  }
}

/**
 * Check if a channel is enabled for a user based on preferences
 */
export function isChannelEnabledForUser(
  preferences: NotificationPreference[], 
  channel: NotificationChannel
): boolean {
  // If no preferences, default to enabled
  if (preferences.length === 0) {
    return true;
  }
  
  // Check if any preference has this channel enabled
  return preferences.some(pref => {
    if (!pref.enabled) {
      return false;
    }
    
    const channels = pref.channels as string[];
    return channels.includes(channel);
  });
}

/**
 * Send an email notification to a user
 */
export async function sendEmailNotification(userId: string, title: string, content: string): Promise<boolean> {
  try {
    // Get user's email
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: {
        email: true
      }
    });
    
    if (!user || !user.email) {
      logger.error('Failed to send email notification: User not found or no email', { userId });
      return false;
    }
    
    // Send email
    await sendEmail({
      to: user.email,
      subject: title,
      text: content,
      html: content // In a real app, you'd have HTML templates
    });
    
    return true;
  } catch (error) {
    logger.error('Failed to send email notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}

/**
 * Send an SMS notification to a user
 */
export async function sendSMSNotification(userId: string, content: string): Promise<boolean> {
  try {
    // Get user's verified SMS device
    const smsDevice = await db.query.smsDevices.findFirst({
      where: and(
        eq(smsDevices.userId, userId),
        eq(smsDevices.verified, true)
      )
    });
    
    if (!smsDevice || !smsDevice.phoneNumber) {
      logger.error('Failed to send SMS notification: No verified SMS device found', { userId });
      return false;
    }
    
    // Send SMS
    await sendSMS(smsDevice.phoneNumber, content);
    
    return true;
  } catch (error) {
    logger.error('Failed to send SMS notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}

/**
 * Send push notification (placeholder)
 */
export async function sendPushNotification(userId: string, title: string, content: string): Promise<boolean> {
  try {
    // Get user's push notification devices
    const devices = await getUserPushDevices(userId);
    
    if (!devices || devices.length === 0) {
      logger.debug('No push notification devices found for user', { userId });
      return false;
    }
    
    // Send to each device
    const promises = devices.map(device => sendPushToDevice(device, title, content));
    const results = await Promise.all(promises);
    
    // Return true if at least one notification was sent successfully
    return results.some(result => result === true);
  } catch (error) {
    logger.error('Failed to send push notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
    });
    return false;
  }
}

/**
 * Get user's push notification devices
 */
export async function getUserPushDevices(userId: string): Promise<any[]> {
  try {
    // Query the database for user's push notification devices
    const devices = await db.select().from(notificationChannels)
      .where(
        and(
          eq(notificationChannels.userId, userId),
          eq(notificationChannels.type, 'push'),
          eq(notificationChannels.active, true)
        )
      );
    
    return devices;
  } catch (error) {
    logger.error('Failed to get user push devices', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
    });
    return [];
  }
}

/**
 * Send push notification to a specific device
 */
export async function sendPushToDevice(device: any, title: string, content: string): Promise<boolean> {
  try {
    // Extract device token and platform
    const { token, platform, metadata } = device;
    
    if (!token) {
      logger.warn('Push device has no token', { deviceId: device.id });
      return false;
    }
    
    // Prepare notification payload
    const payload = {
      title,
      body: content,
      data: {
        notificationType: 'app_notification',
        timestamp: new Date().toISOString(),
      },
    };
    
    // Send based on platform
    if (platform === 'ios') {
      return await sendApplePushNotification(token, payload);
    } else if (platform === 'android') {
      return await sendFirebasePushNotification(token, payload);
    } else if (platform === 'web') {
      return await sendWebPushNotification(token, payload);
    } else {
      logger.warn('Unknown push notification platform', { platform, deviceId: device.id });
      return false;
    }
  } catch (error) {
    logger.error('Failed to send push to device', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deviceId: device?.id,
    });
    return false;
  }
}

/**
 * Generate JWT token for Apple Push Notification Service
 * @param keyId APNs Key ID
 * @param teamId Apple Developer Team ID
 * @param privateKey Private key content from p8 file
 * @returns JWT token for APNs authentication
 */
async function generateApnsJWT(keyId: string, teamId: string, privateKey: string): Promise<string> {
  try {
    // Create the JWT header
    const header = {
      alg: 'ES256',
      kid: keyId
    };
    
    // Create the JWT payload
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: teamId,
      iat: now,
      exp: now + 3600 // Token valid for 1 hour
    };
    
    // Encode header and payload
    const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
      
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    
    // Create the signature base
    const signatureBase = `${encodedHeader}.${encodedPayload}`;
    
    // Import the private key
    const key = await crypto.subtle.importKey(
      'pkcs8',
      convertPEMToDER(privateKey),
      {
        name: 'ECDSA',
        namedCurve: 'P-256'
      },
      false,
      ['sign']
    );
    
    // Sign the JWT
    const signature = await crypto.subtle.sign(
      {
        name: 'ECDSA',
        hash: { name: 'SHA-256' }
      },
      key,
      new TextEncoder().encode(signatureBase)
    );
    
    // Encode the signature
    const encodedSignature = Buffer.from(signature)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    
    // Return the complete JWT
    return `${signatureBase}.${encodedSignature}`;
  } catch (error) {
    logger.error('Error generating APNs JWT', {
      error: error instanceof Error ? error.message : 'Unknown error',
      keyId,
      teamId
    });
    throw error;
  }
}

/**
 * Convert PEM format private key to DER format
 * @param pem PEM format private key
 * @returns DER format as ArrayBuffer
 */
function convertPEMToDER(pem: string): ArrayBuffer {
  // Remove header, footer and newlines
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\n/g, '');
  
  // Convert base64 to binary
  const binary = Buffer.from(base64, 'base64');
  
  // Return as ArrayBuffer
  return binary.buffer.slice(
    binary.byteOffset,
    binary.byteOffset + binary.byteLength
  );
}

/**
 * Send Apple Push Notification
 */
export async function sendApplePushNotification(token: string, payload: any): Promise<boolean> {
  try {
    // Check if APNs credentials are configured
    const apnsKeyId = env.APNS_KEY_ID;
    const apnsTeamId = env.APNS_TEAM_ID;
    const apnsKeyPath = env.APNS_KEY_PATH;
    const apnsBundleId = env.APNS_BUNDLE_ID;
    
    if (!apnsKeyId || !apnsTeamId || !apnsKeyPath || !apnsBundleId) {
      logger.warn('APNs credentials not configured, cannot send iOS push notification');
      return false;
    }
    
    // Implementation for Apple Push Notification Service (APNs)
    try {
      // 1. Load the p8 key file
      const keyFilePath = apnsKeyPath;
      const keyData = await Bun.file(keyFilePath).text();
      
      // 2. Generate JWT token for APNs authentication
      const jwt = await generateApnsJWT(apnsKeyId, apnsTeamId, keyData);
      
      // 3. Prepare the notification payload
      const apnsPayload = JSON.stringify({
        aps: {
          alert: {
            title: payload.title,
            body: payload.body
          },
          badge: payload.badge || 1,
          sound: payload.sound || 'default',
          'content-available': payload.contentAvailable || 0,
          'mutable-content': payload.mutableContent || 0
        },
        ...payload.data
      });
      
      // 4. Determine if we're using production or development APNs
      const isProduction = env.NODE_ENV === 'production';
      const apnsHost = isProduction 
        ? 'https://api.push.apple.com' 
        : 'https://api.sandbox.push.apple.com';
      
      // 5. Send the notification
      const response = await fetch(
        `${apnsHost}/3/device/${token}`, 
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apns-topic': apnsBundleId,
            'apns-push-type': 'alert',
            'apns-priority': '10',
            'authorization': `bearer ${jwt}`
          },
          body: apnsPayload
        }
      );
      
      // 6. Handle the response
      if (response.ok) {
        logger.info('Apple push notification sent successfully', {
          token: token.substring(0, 8) + '...'
        });
        return true;
      } else {
        const errorData = await response.json();
        logger.error('APNs error', { 
          status: response.status, 
          error: errorData 
        });
        return false;
      }
    } catch (error) {
      logger.error('Error generating APNs JWT or sending notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        token: token.substring(0, 8) + '...'
      });
      return false;
    }
    
    return true;
  } catch (error) {
    logger.error('Error sending Apple push notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      token: token.substring(0, 8) + '...'
    });
    return false;
  }
}

/**
 * Send Firebase Push Notification (Android)
 */
export async function sendFirebasePushNotification(token: string, payload: any): Promise<boolean> {
  try {
    // Check if Firebase credentials are configured in environment
    const fcmServerKey = env.FIREBASE_SERVER_KEY;
    if (!fcmServerKey) {
      logger.warn('Firebase Server Key not configured, cannot send push notification');
      return false;
    }
    
    // Prepare FCM payload
    const fcmPayload = {
      to: token,
      notification: {
        title: payload.title,
        body: payload.body,
        sound: 'default',
        badge: '1',
        click_action: 'OPEN_APP'
      },
      data: payload.data || {}
    };
    
    // Send to FCM
    const response = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `key=${fcmServerKey}`
      },
      body: JSON.stringify(fcmPayload)
    });
    
    // Parse response
    const responseData = await response.json() as { 
      success: number; 
      failure: number; 
      results?: Array<{ error?: string }> 
    };
    
    if (response.ok && responseData.success > 0) {
      logger.info('Firebase push notification sent successfully', {
        token: token.substring(0, 8) + '...',
        success: responseData.success
      });
      return true;
    } else {
      logger.error('Failed to send Firebase push notification', {
        token: token.substring(0, 8) + '...',
        status: response.status,
        failure: responseData.failure,
        errors: responseData.results
      });
      return false;
    }
  } catch (error) {
    logger.error('Error sending Firebase push notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      token: token.substring(0, 8) + '...'
    });
    return false;
  }
}

/**
 * Send Web Push Notification
 */
export async function sendWebPushNotification(subscription: string, payload: any): Promise<boolean> {
  try {
    // Check if web push is configured
    const webPushPublicKey = env.WEB_PUSH_PUBLIC_KEY;
    const webPushPrivateKey = env.WEB_PUSH_PRIVATE_KEY;
    
    if (!webPushPublicKey || !webPushPrivateKey) {
      logger.warn('Web Push keys not configured, cannot send web push notification');
      return false;
    }
    
    // Parse subscription string to JSON if needed
    let subscriptionObject;
    try {
      subscriptionObject = typeof subscription === 'string' ? JSON.parse(subscription) : subscription;
    } catch (error) {
      logger.error('Invalid web push subscription format', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return false;
    }
    
    // Validate subscription
    if (!subscriptionObject || !subscriptionObject.endpoint || !subscriptionObject.keys) {
      logger.error('Invalid web push subscription object', { subscription: subscriptionObject });
      return false;
    }
    
    // Prepare notification payload
    const notificationPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon || '/img/notification-icon.png',
      badge: payload.badge || '/img/notification-badge.png',
      data: payload.data || {},
      actions: payload.actions || []
    });
    
    // Import the web-push library dynamically
    const webpush = await import('web-push');
    
    // Set VAPID details for web push
    const contactEmail = env.WEB_PUSH_CONTACT_EMAIL || 'admin@example.com';
    webpush.setVapidDetails(
      `mailto:${contactEmail}`,
      webPushPublicKey,
      webPushPrivateKey
    );
    
    // Send the notification
    try {
      const result = await webpush.sendNotification(
        subscriptionObject,
        notificationPayload
      );
      
      logger.info('Web Push notification sent successfully', {
        endpoint: subscriptionObject.endpoint.substring(0, 30) + '...',
        statusCode: result.statusCode
      });
      
      return true;
    } catch (error) {
      logger.error('Failed to send Web Push notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
      });
      
      // Check if subscription is expired or invalid
      if (error instanceof Error && 
          (error.message.includes('410') || error.message.includes('404'))) {
        logger.info('Removing expired or invalid web push subscription', {
          endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
        });
        
        try {
          // Import web-push service dynamically to avoid circular dependencies
          const webPushService = await import('./web-push.service');
          
          // Remove the expired subscription from database
          const removed = await webPushService.removeSubscription(subscriptionObject.endpoint);
          
          if (removed) {
            logger.info('Successfully removed expired web push subscription', {
              endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
            });
          } else {
            logger.warn('Failed to remove expired web push subscription - not found', {
              endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
            });
          }
        } catch (removalError) {
          logger.error('Error removing expired web push subscription', {
            error: removalError instanceof Error ? removalError.message : 'Unknown error',
            endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
          });
        }
      }
      
      return false;
    }
    
    return true;
  } catch (error) {
    logger.error('Error sending Web Push notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      subscription: typeof subscription === 'string' ? 
        subscription.substring(0, 20) + '...' : 
        'object'
    });
    return false;
  }
}

/**
 * Send WebSocket notification
 */
export function sendWebSocketNotification(userId: string, notification: Notification): boolean {
  try {
    // Send notification via WebSocket
    webSocketManager.sendNotificationToUser(userId, {
      id: notification.id,
      title: notification.title,
      content: notification.content,
      type: notification.type,
      createdAt: notification.createdAt,
      metadata: notification.metadata,
    });
    
    return true;
  } catch (error) {
    logger.error('Failed to send WebSocket notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
    });
    return false;
  }
}

/**
 * Send notification to all users in a tenant
 */
export async function sendTenantNotification(
  tenantId: string,
  title: string,
  content: string,
  type: NotificationType = NotificationType.INFO,
  channels: NotificationChannel[] = [NotificationChannel.IN_APP, NotificationChannel.WEBSOCKET]
): Promise<boolean> {
  try {
    // Get all users in the tenant
    const users = await db.select().from(db.query.users).where(
      eq(db.query.users.tenantId, tenantId)
    );
    
    if (users.length === 0) {
      return false;
    }
    
    // Send notification to each user
    const promises = users.map(user => 
      sendNotification({
        userId: user.id,
        tenantId,
        title,
        content,
        type,
        channels,
      })
    );
    
    const results = await Promise.all(promises);
    
    // Also send directly via WebSocket to all users in the tenant
    if (channels.includes(NotificationChannel.WEBSOCKET)) {
      webSocketManager.sendNotificationToTenant(tenantId, {
        title,
        content,
        type,
        createdAt: new Date(),
      });
    }
    
    // Return true if at least one notification was sent successfully
    return results.some(result => result === true);
  } catch (error) {
    logger.error('Failed to send tenant notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId,
    });
    return false;
  }
}

/**
 * Get user notifications with pagination
 * 
 * @param userId User ID
 * @param page Page number
 * @param limit Items per page
 * @param status Filter by status
 * @param tenantId Filter by tenant ID
 * @returns Notifications and total count
 */
export async function getUserNotifications(
  userId: string, 
  page = 1, 
  limit = 10, 
  status?: NotificationStatus,
  tenantId?: string
): Promise<{ notifications: Notification[], total: number }> {
  try {
    // Calculate offset
    const offset = (page - 1) * limit;
    
    // Build query
    let query = db.select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);
    
    // Add status filter if provided
    if (status) {
      query = query.where(eq(notifications.status, status));
    }
    
    // Add tenant filter if provided
    if (tenantId !== undefined) {
      query = query.where(eq(notifications.tenantId, tenantId));
    }
    
    // Execute query
    const results = await query;
    
    // Get total count
    const countQuery = db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(eq(notifications.userId, userId));
    
    // Add status filter to count query if provided
    if (status) {
      countQuery.where(eq(notifications.status, status));
    }
    
    // Add tenant filter to count query if provided
    if (tenantId !== undefined) {
      countQuery.where(eq(notifications.tenantId, tenantId));
    }
    
    const countResult = await countQuery;
    const total = countResult[0]?.count || 0;
    
    return { notifications: results, total };
  } catch (error) {
    logger.error('Failed to get user notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
      page,
      limit,
      status,
      tenantId
    });
    return { notifications: [], total: 0 };
  }
}

/**
 * Mark notification as read
 */
export async function markNotificationAsRead(id: string, userId: string, tenantId?: string): Promise<boolean> {
  try {
    let result;
    
    if (tenantId !== undefined) {
      result = await db
        .update(notifications)
        .set({
          status: NotificationStatus.READ,
          readAt: new Date(),
        })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId),
            or(
              eq(notifications.tenantId, tenantId),
              isNull(notifications.tenantId)
            )
          )
        )
        .returning();
    } else {
      result = await db
        .update(notifications)
        .set({
          status: NotificationStatus.READ,
          readAt: new Date(),
        })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId)
          )
        )
        .returning();
    }
    
    return result.length > 0;
  } catch (error) {
    logger.error('Failed to mark notification as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      id,
      userId,
      tenantId,
    });
    
    return false;
  }
}

/**
 * Mark all notifications as read
 */
export async function markAllNotificationsAsRead(userId: string, tenantId?: string): Promise<boolean> {
  try {
    if (tenantId !== undefined) {
      await db
        .update(notifications)
        .set({
          status: NotificationStatus.READ,
          readAt: new Date(),
        })
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.status, NotificationStatus.UNREAD),
            or(
              eq(notifications.tenantId, tenantId),
              isNull(notifications.tenantId)
            )
          )
        );
    } else {
      await db
        .update(notifications)
        .set({
          status: NotificationStatus.READ,
          readAt: new Date(),
        })
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.status, NotificationStatus.UNREAD)
          )
        );
    }
    
    return true;
  } catch (error) {
    logger.error('Failed to mark all notifications as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    
    return false;
  }
}

/**
 * Delete notification
 */
export async function deleteNotification(id: string, userId: string, tenantId?: string): Promise<boolean> {
  try {
    let result;
    
    if (tenantId !== undefined) {
      result = await db
        .delete(notifications)
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId),
            or(
              eq(notifications.tenantId, tenantId),
              isNull(notifications.tenantId)
            )
          )
        )
        .returning();
    } else {
      result = await db
        .delete(notifications)
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId)
          )
        )
        .returning();
    }
    
    return result.length > 0;
  } catch (error) {
    logger.error('Failed to delete notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      id,
      userId,
      tenantId,
    });
    
    return false;
  }
}

/**
 * Get notification templates for a tenant
 * 
 * @param tenantId Tenant ID
 * @param page Page number
 * @param limit Items per page
 * @returns Templates and total count
 */
export async function getNotificationTemplates(
  tenantId?: string,
  page = 1,
  limit = 10
): Promise<{ templates: NotificationTemplate[], total: number }> {
  try {
    // Calculate offset
    const offset = (page - 1) * limit;
    
    // Build query
    let query = db.select()
      .from(notificationTemplates)
      .limit(limit)
      .offset(offset)
      .orderBy(desc(notificationTemplates.createdAt));
    
    // Add tenant filter if provided
    if (tenantId !== undefined) {
      query = query.where(
        or(
          eq(notificationTemplates.tenantId, tenantId),
          isNull(notificationTemplates.tenantId)
        )
      );
    }
    
    // Execute query
    const templates = await query;
    
    // Count total
    const countQuery = db
      .select({ count: sql<number>`count(*)` })
      .from(notificationTemplates);
    
    // Add tenant filter to count query if provided
    if (tenantId !== undefined) {
      countQuery.where(
        or(
          eq(notificationTemplates.tenantId, tenantId),
          isNull(notificationTemplates.tenantId)
        )
      );
    }
    
    const countResult = await countQuery;
    const total = countResult[0]?.count || 0;
    
    return { templates, total };
  } catch (error) {
    logger.error('Failed to get notification templates', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId
    });
    return { templates: [], total: 0 };
  }
}

/**
 * Create notification template
 */
export async function createNotificationTemplate(template: NewNotificationTemplate): Promise<NotificationTemplate | null> {
  try {
    const [newTemplate] = await db.insert(notificationTemplates)
      .values(template)
      .returning();
    
    return newTemplate || null;
  } catch (error) {
    logger.error('Failed to create notification template', {
      error: error instanceof Error ? error.message : 'Unknown error',
      template,
    });
    
    return null;
  }
}

/**
 * Update notification template
 */
export async function updateNotificationTemplate(
  id: string, 
  template: Partial<NotificationTemplate>
): Promise<NotificationTemplate | null> {
  try {
    const [updatedTemplate] = await db.update(notificationTemplates)
      .set({
        ...template,
        updatedAt: new Date()
      })
      .where(eq(notificationTemplates.id, id))
      .returning();
    
    return updatedTemplate || null;
  } catch (error) {
    logger.error('Failed to update notification template', {
      error: error instanceof Error ? error.message : 'Unknown error',
      templateId: id,
    });
    
    return null;
  }
}


/**
 * Get user's notification channels
 */
export async function getUserNotificationChannels(userId: string): Promise<DbNotificationChannel[]> {
  try {
    const result = await db.query.notificationChannels.findMany({
      where: and(
        eq(notificationChannels.userId, userId),
        eq(notificationChannels.enabled, true)
      )
    });
    
    return result;
  } catch (error) {
    logger.error('Failed to get user notification channels', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    
    return [];
  }
}

/**
 * Update notification preferences
 */
export async function updateNotificationPreferences(
  userId: string,
  category: string,
  channels: string[],
  enabled: boolean,
  tenantId?: string
): Promise<NotificationPreference | null> {
  try {
    // Check if preference already exists
    let existingPrefs;
    
    if (tenantId !== undefined) {
      existingPrefs = await db
        .select()
        .from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.userId, userId),
            eq(notificationPreferences.category, category),
            eq(notificationPreferences.tenantId, tenantId)
          )
        );
    } else {
      existingPrefs = await db
        .select()
        .from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.userId, userId),
            eq(notificationPreferences.category, category)
          )
        );
    }
    
    if (existingPrefs.length > 0) {
      // Update existing preference
      const [updatedPref] = await db
        .update(notificationPreferences)
        .set({
          channels: channels as any,
          enabled,
          updatedAt: new Date()
        })
        .where(eq(notificationPreferences.id, existingPrefs[0].id))
        .returning();
      
      return updatedPref || null;
    } else {
      // Create new preference
      const [newPref] = await db
        .insert(notificationPreferences)
        .values({
          userId,
          tenantId,
          category,
          channels: channels as any,
          enabled,
        })
        .returning();
      
      return newPref || null;
    }
  } catch (error) {
    logger.error('Failed to update notification preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      category,
      tenantId
    });
    return null;
  }
}

/**
 * Get unread notification count
 */
export async function getUnreadNotificationCount(userId: string, tenantId?: string): Promise<number> {
  try {
    let result;
    
    if (tenantId !== undefined) {
      result = await db
        .select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.status, NotificationStatus.UNREAD),
            or(
              eq(notifications.tenantId, tenantId),
              isNull(notifications.tenantId)
            )
          )
        );
    } else {
      result = await db
        .select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.status, NotificationStatus.UNREAD)
          )
        );
    }
    
    return result[0]?.count || 0;
  } catch (error) {
    logger.error('Failed to get unread notification count', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    
    return 0;
  }
}

/**
 * Get WebSocket device by token
 */
export async function getWebSocketDeviceByToken(deviceToken: string): Promise<NotificationWebsocketDevice | null> {
  try {
    const devices = await db.select()
      .from(notificationWebsocketDevices)
      .where(eq(notificationWebsocketDevices.deviceToken, deviceToken))
      .limit(1);
    
    return devices[0] || null;
  } catch (error) {
    logger.error('Failed to get WebSocket device by token', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deviceToken,
    });
    
    return null;
  }
}

/**
 * Register WebSocket device
 */
export async function registerWebSocketDevice(device: NewNotificationWebsocketDevice): Promise<NotificationWebsocketDevice | null> {
  try {
    const [newDevice] = await db.insert(notificationWebsocketDevices)
      .values(device)
      .returning();
    
    return newDevice || null;
  } catch (error) {
    logger.error('Failed to register WebSocket device', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId: device.userId,
    });
    
    return null;
  }
}

/**
 * Update WebSocket device
 */
export async function updateWebSocketDevice(
  id: string, 
  updates: Partial<NotificationWebsocketDevice>
): Promise<NotificationWebsocketDevice | null> {
  try {
    const [updatedDevice] = await db.update(notificationWebsocketDevices)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(notificationWebsocketDevices.id, id))
      .returning();
    
    return updatedDevice || null;
  } catch (error) {
    logger.error('Failed to update WebSocket device', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deviceId: id,
    });
    
    return null;
  }
}

/**
 * Unregister WebSocket device
 */
export async function unregisterWebSocketDevice(deviceToken: string, userId: string): Promise<boolean> {
  try {
    await db.delete(notificationWebsocketDevices)
      .where(
        and(
          eq(notificationWebsocketDevices.deviceToken, deviceToken),
          eq(notificationWebsocketDevices.userId, userId)
        )
      );
    
    return true;
  } catch (error) {
    logger.error('Failed to unregister WebSocket device', {
      error: error instanceof Error ? error.message : 'Unknown error',
      deviceToken,
      userId,
    });
    
    return false;
  }
}

/**
 * Get user's WebSocket devices
 */
export async function getUserWebSocketDevices(userId: string): Promise<NotificationWebsocketDevice[]> {
  try {
    return await db.select()
      .from(notificationWebsocketDevices)
      .where(eq(notificationWebsocketDevices.userId, userId));
  } catch (error) {
    logger.error('Failed to get user WebSocket devices', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
    });
    
    return [];
  }
}

/**
 * Clean up inactive WebSocket devices
 */
export async function cleanupInactiveWebSocketDevices(olderThan: Date): Promise<number> {
  try {
    const result = await db.delete(notificationWebsocketDevices)
      .where(sql`${notificationWebsocketDevices.lastActiveAt} < ${olderThan}`)
      .returning({ id: notificationWebsocketDevices.id });
    
    return result.length;
  } catch (error) {
    logger.error('Failed to clean up inactive WebSocket devices', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return 0;
  }
}

/**
 * Send batch notifications to multiple users with retry mechanism
 * 
 * @param options Batch notification options
 * @returns Object with success, failure and total counts
 */
export async function sendBatchNotification(options: BatchNotificationOptions): Promise<{ success: number; failed: number; total: number }> {
  const { userIds, tenantId, templateId, title, content, type, channels = [NotificationChannel.IN_APP], metadata = {}, expiresAt } = options;
  
  if (!userIds || userIds.length === 0) {
    logger.warn('No users specified for batch notification');
    return { success: 0, failed: 0, total: 0 };
  }
  
  logger.info(`Sending batch notification to ${userIds.length} users`, {
    tenantId,
    templateId,
    channels
  });
  
  let success = 0;
  let failed = 0;
  const total = userIds.length;
  const batchSize = 100; // Process in batches of 100 users
  const maxRetries = 3;   // Maximum number of retries for failed notifications
  
  // Process users in batches to avoid memory issues
  for (let i = 0; i < userIds.length; i += batchSize) {
    const batch = userIds.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (userId) => {
        let retries = 0;
        let success = false;
        
        // Retry logic for failed notifications
        while (retries < maxRetries && !success) {
          try {
            await sendNotification({
              userId,
              tenantId,
              templateId,
              title,
              content,
              type,
              channels,
              metadata,
              expiresAt
            });
            success = true;
          } catch (error) {
            retries++;
            logger.warn(`Failed to send notification to user ${userId}, retry ${retries}/${maxRetries}`, {
              error: error instanceof Error ? error.message : 'Unknown error'
            });
            
            // Wait before retrying (exponential backoff)
            if (retries < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, retries - 1)));
            }
          }
        }
        
        return success;
      })
    );
    
    // Count successes and failures
    results.forEach(result => {
      if (result.status === 'fulfilled' && result.value === true) {
        success++;
      } else {
        failed++;
      }
    });
    
    // Log progress for large batches
    if (userIds.length > batchSize) {
      logger.info(`Batch notification progress: ${i + batch.length}/${userIds.length} processed`, {
        success,
        failed
      });
    }
  }
  
  logger.info(`Batch notification completed`, {
    total,
    success,
    failed
  });
  
  return { success, failed, total };
}



/**
 * Send targeted notifications based on user activity filters
 */
export async function sendTargetedNotificationsByActivity(
  options: Omit<SendNotificationOptions, 'userId'>,
  activityFilter: UserActivityFilter
): Promise<{ success: number; failed: number; total: number }> {
  try {
    // Build query to find matching users
    let query = db.select({ id: users.id })
      .from(users)
      .where(eq(users.active, true));
    
    // Apply activity filters
    if (activityFilter.lastActiveAfter) {
      query = query.where(gt(users.lastActiveAt, activityFilter.lastActiveAfter));
    }
    
    if (activityFilter.lastActiveBefore) {
      query = query.where(lt(users.lastActiveAt, activityFilter.lastActiveBefore));
    }
    
    if (activityFilter.hasLoggedInSince) {
      query = query.where(gt(users.lastLoginAt, activityFilter.hasLoggedInSince));
    }
    
    if (activityFilter.hasNotLoggedInSince) {
      query = query.where(
        or(
          lt(users.lastLoginAt, activityFilter.hasNotLoggedInSince),
          isNull(users.lastLoginAt)
        )
      );
    }
    
    // Apply tenant filter
    if (activityFilter.tenantId) {
      query = query.innerJoin(
        userTenants,
        and(
          eq(users.id, userTenants.userId),
          eq(userTenants.tenantId, activityFilter.tenantId)
        )
      );
    }
    
    // Apply permission filter
    if (activityFilter.withPermission) {
      query = query.innerJoin(
        userPermissions,
        eq(users.id, userPermissions.userId)
      ).innerJoin(
        permissions,
        and(
          eq(userPermissions.permissionId, permissions.id),
          eq(permissions.name, activityFilter.withPermission)
        )
      );
    }
    
    // Apply role filter
    if (activityFilter.withRole) {
      query = query.innerJoin(
        userRoles,
        eq(users.id, userRoles.userId)
      ).where(eq(userRoles.roleId, activityFilter.withRole));
    }
    
    // Execute query to get user IDs
    const matchingUsers = await query;
    const userIds = matchingUsers.map(user => user.id);
    
    if (userIds.length === 0) {
      return { success: 0, failed: 0, total: 0 };
    }
    
    // Send notifications to all matching users
    const result = await sendBatchNotification({
      userIds,
      title: options.title,
      content: options.content,
      type: options.type,
      channels: options.channels,
      metadata: options.metadata,
      tenantId: options.tenantId,
      templateId: options.templateId,
      expiresAt: options.expiresAt
    });
    
    return {
      ...result,
      total: userIds.length
    };
  } catch (error) {
    logger.error('Failed to send targeted notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      activityFilter
    });
    return { success: 0, failed: 0, total: 0 };
  }
}

/**
 * Enable or disable a notification channel for a user
 */
export async function setNotificationChannelEnabled(
  userId: string,
  channel: string,
  enabled: boolean
): Promise<boolean> {
  try {
    // Check if channel exists
    const existingChannel = await db.query.notificationChannels.findFirst({
      where: and(
        eq(notificationChannels.userId, userId),
        eq(notificationChannels.channel, channel)
      )
    });
    
    if (existingChannel) {
      // Update existing channel
      await db.update(notificationChannels)
        .set({ 
          enabled,
          updatedAt: new Date()
        })
        .where(eq(notificationChannels.id, existingChannel.id));
    } else {
      // Create new channel
      await db.insert(notificationChannels)
        .values({
          userId,
          channel,
          enabled,
          createdAt: new Date(),
          updatedAt: new Date()
        });
    }
    
    return true;
  } catch (error) {
    logger.error('Failed to set notification channel enabled status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
      channel,
      enabled
    });
    return false;
  }
}

/**
 * Generate a temporary ID for WebSocket notifications
 */
function generateTempId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
}

// Notification Analytics and Insights System
export class NotificationAnalytics {
  private analyticsData: Map<string, NotificationAnalyticsData> = new Map();
  private engagementMetrics: Map<string, UserEngagementMetrics> = new Map();
  private performanceMetrics: Map<string, ChannelPerformanceMetrics> = new Map();
  private insightsCache: Map<string, AnalyticsInsight[]> = new Map();
  private lastAnalysisTime = 0;

  constructor() {
    this.initializeAnalytics();
    this.startPeriodicAnalysis();
  }

  private initializeAnalytics(): void {
    // Initialize channel performance tracking
    Object.values(NotificationChannel).forEach(channel => {
      this.performanceMetrics.set(channel, {
        channel,
        totalSent: 0,
        delivered: 0,
        opened: 0,
        clicked: 0,
        failed: 0,
        avgDeliveryTime: 0,
        avgResponseTime: 0,
        deliveryRate: 0,
        engagementRate: 0,
        lastUpdated: new Date(),
        hourlyStats: new Map(),
        dailyStats: new Map()
      });
    });

    logger.info('Notification analytics system initialized');
  }

  /**
   * Record notification event for analytics
   */
  async recordEvent(
    event: NotificationEvent,
    metadata: NotificationEventMetadata
  ): Promise<void> {
    try {
      const { userId, notificationId, channel, timestamp = new Date() } = metadata;
      
      // Update user engagement metrics
      await this.updateUserEngagementMetrics(userId, event, metadata);
      
      // Update channel performance metrics
      await this.updateChannelPerformanceMetrics(channel, event, metadata);
      
      // Store event in analytics data
      await this.storeAnalyticsEvent(event, metadata);
      
      // Trigger real-time insights if significant event
      if (this.isSignificantEvent(event)) {
        await this.generateRealTimeInsights(metadata);
      }

    } catch (error) {
      logger.error('Failed to record notification analytics event', { 
        event, 
        metadata, 
        error 
      });
    }
  }

  /**
   * Generate comprehensive analytics report
   */
  async generateAnalyticsReport(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<NotificationAnalyticsReport> {
    const startTime = Date.now();
    
    try {
      // Gather data from different sources
      const [
        overviewMetrics,
        channelPerformance,
        userEngagement,
        deliveryTrends,
        contentPerformance,
        insights
      ] = await Promise.all([
        this.calculateOverviewMetrics(timeRange, filters),
        this.analyzeChannelPerformance(timeRange, filters),
        this.analyzeUserEngagement(timeRange, filters),
        this.analyzeDeliveryTrends(timeRange, filters),
        this.analyzeContentPerformance(timeRange, filters),
        this.generateInsights(timeRange, filters)
      ]);

      const report: NotificationAnalyticsReport = {
        timeRange,
        filters,
        overview: overviewMetrics,
        channelPerformance,
        userEngagement,
        deliveryTrends,
        contentPerformance,
        insights,
        recommendations: await this.generateRecommendations(insights),
        generatedAt: new Date(),
        generationTime: Date.now() - startTime
      };

      // Cache the report for future reference
      await this.cacheAnalyticsReport(report);

      return report;
    } catch (error) {
      logger.error('Failed to generate analytics report', { timeRange, filters, error });
      throw error;
    }
  }

  /**
   * Get real-time notification metrics
   */
  async getRealTimeMetrics(): Promise<RealTimeNotificationMetrics> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    
    // Get metrics from the last hour
    const recentMetrics = await this.calculateOverviewMetrics({
      start: oneHourAgo,
      end: now
    });

    // Calculate rates per minute
    const ratesPerMinute = {
      sent: recentMetrics.totalSent / 60,
      delivered: recentMetrics.totalDelivered / 60,
      opened: recentMetrics.totalOpened / 60,
      failed: recentMetrics.totalFailed / 60
    };

    // Get active channels
    const activeChannels = Array.from(this.performanceMetrics.values())
      .filter(metrics => metrics.totalSent > 0)
      .map(metrics => ({
        channel: metrics.channel,
        deliveryRate: metrics.deliveryRate,
        engagementRate: metrics.engagementRate
      }));

    // Get top performing content
    const topContent = await this.getTopPerformingContent(oneHourAgo);

    return {
      timestamp: now,
      ratesPerMinute,
      activeChannels,
      topContent,
      systemHealth: await this.getSystemHealthMetrics(),
      alerts: await this.getActiveAlerts()
    };
  }

  /**
   * Generate actionable insights
   */
  async generateInsights(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<AnalyticsInsight[]> {
    const insights: AnalyticsInsight[] = [];

    try {
      // Analyze delivery performance
      const deliveryInsights = await this.analyzeDeliveryPerformance(timeRange, filters);
      insights.push(...deliveryInsights);

      // Analyze user engagement patterns
      const engagementInsights = await this.analyzeEngagementPatterns(timeRange, filters);
      insights.push(...engagementInsights);

      // Analyze timing optimization
      const timingInsights = await this.analyzeOptimalTiming(timeRange, filters);
      insights.push(...timingInsights);

      // Analyze content performance
      const contentInsights = await this.analyzeContentEffectiveness(timeRange, filters);
      insights.push(...contentInsights);

      // Analyze channel optimization
      const channelInsights = await this.analyzeChannelOptimization(timeRange, filters);
      insights.push(...channelInsights);

      // Sort insights by impact and confidence
      insights.sort((a, b) => {
        const scoreA = a.impact * a.confidence;
        const scoreB = b.impact * b.confidence;
        return scoreB - scoreA;
      });

      return insights.slice(0, 10); // Return top 10 insights
    } catch (error) {
      logger.error('Failed to generate insights', { timeRange, filters, error });
      return [];
    }
  }

  /**
   * Analyze delivery performance and identify issues
   */
  private async analyzeDeliveryPerformance(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<AnalyticsInsight[]> {
    const insights: AnalyticsInsight[] = [];

    // Check for delivery rate issues
    for (const [channel, metrics] of this.performanceMetrics.entries()) {
      if (metrics.deliveryRate < 0.85) { // Less than 85% delivery rate
        insights.push({
          type: 'delivery_issue',
          severity: 'high',
          title: `Low delivery rate for ${channel}`,
          description: `${channel} channel has a delivery rate of ${(metrics.deliveryRate * 100).toFixed(1)}%, which is below the recommended 85%`,
          impact: 0.9,
          confidence: 0.95,
          actionable: true,
          recommendations: [
            `Review ${channel} configuration and credentials`,
            'Check for blocked domains or phone numbers',
            'Implement retry logic with exponential backoff',
            'Monitor third-party service status'
          ],
          metadata: {
            channel,
            currentRate: metrics.deliveryRate,
            recommendedRate: 0.85,
            affectedNotifications: metrics.failed
          }
        });
      }

      // Check for slow delivery times
      if (metrics.avgDeliveryTime > 30000) { // More than 30 seconds
        insights.push({
          type: 'performance_issue',
          severity: 'medium',
          title: `Slow delivery times for ${channel}`,
          description: `Average delivery time for ${channel} is ${(metrics.avgDeliveryTime / 1000).toFixed(1)} seconds`,
          impact: 0.7,
          confidence: 0.8,
          actionable: true,
          recommendations: [
            'Optimize notification payload size',
            'Implement connection pooling',
            'Consider regional delivery endpoints',
            'Review rate limiting configuration'
          ],
          metadata: {
            channel,
            currentTime: metrics.avgDeliveryTime,
            recommendedTime: 5000
          }
        });
      }
    }

    return insights;
  }

  /**
   * Analyze user engagement patterns
   */
  private async analyzeEngagementPatterns(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<AnalyticsInsight[]> {
    const insights: AnalyticsInsight[] = [];

    // Analyze engagement by time of day
    const hourlyEngagement = await this.getHourlyEngagementRates(timeRange);
    const bestHours = Object.entries(hourlyEngagement)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 3)
      .map(([hour]) => parseInt(hour));

    if (bestHours.length > 0) {
      insights.push({
        type: 'timing_optimization',
        severity: 'low',
        title: 'Optimal delivery times identified',
        description: `Users are most engaged at hours: ${bestHours.join(', ')}`,
        impact: 0.6,
        confidence: 0.9,
        actionable: true,
        recommendations: [
          `Schedule promotional notifications during peak hours: ${bestHours.join(', ')}`,
          'Implement time zone-aware delivery',
          'Use delayed delivery for non-urgent notifications',
          'A/B test different delivery times'
        ],
        metadata: {
          bestHours,
          engagementRates: hourlyEngagement
        }
      });
    }

    // Analyze channel preferences
    const channelEngagement = await this.getChannelEngagementRates(timeRange);
    const topChannel = Object.entries(channelEngagement)
      .sort(([,a], [,b]) => b - a)[0];

    if (topChannel && topChannel[1] > 0.3) {
      insights.push({
        type: 'channel_optimization',
        severity: 'low',
        title: `${topChannel[0]} shows highest engagement`,
        description: `${topChannel[0]} has an engagement rate of ${(topChannel[1] * 100).toFixed(1)}%`,
        impact: 0.5,
        confidence: 0.85,
        actionable: true,
        recommendations: [
          `Prioritize ${topChannel[0]} for important notifications`,
          'Migrate users from low-performing channels',
          'Optimize content for high-performing channels',
          'Increase frequency for engaged channels'
        ],
        metadata: {
          topChannel: topChannel[0],
          engagementRate: topChannel[1],
          allChannelRates: channelEngagement
        }
      });
    }

    return insights;
  }

  /**
   * Analyze optimal timing for notifications
   */
  private async analyzeOptimalTiming(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<AnalyticsInsight[]> {
    const insights: AnalyticsInsight[] = [];

    // Analyze day-of-week patterns
    const dailyEngagement = await this.getDailyEngagementRates(timeRange);
    const weekdayAvg = [1,2,3,4,5].reduce((sum, day) => sum + (dailyEngagement[day] || 0), 0) / 5;
    const weekendAvg = [0,6].reduce((sum, day) => sum + (dailyEngagement[day] || 0), 0) / 2;

    if (weekdayAvg > weekendAvg * 1.2) {
      insights.push({
        type: 'timing_optimization',
        severity: 'low',
        title: 'Weekday notifications perform better',
        description: `Weekday engagement (${(weekdayAvg * 100).toFixed(1)}%) is significantly higher than weekend (${(weekendAvg * 100).toFixed(1)}%)`,
        impact: 0.4,
        confidence: 0.8,
        actionable: true,
        recommendations: [
          'Schedule important notifications for weekdays',
          'Reduce notification frequency on weekends',
          'Create weekend-specific content',
          'Implement day-of-week targeting'
        ],
        metadata: {
          weekdayAvg,
          weekendAvg,
          dailyRates: dailyEngagement
        }
      });
    }

    return insights;
  }

  /**
   * Analyze content effectiveness
   */
  private async analyzeContentEffectiveness(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<AnalyticsInsight[]> {
    const insights: AnalyticsInsight[] = [];

    // Analyze title length impact
    const titleLengthAnalysis = await this.analyzeTitleLengthPerformance(timeRange);
    if (titleLengthAnalysis.optimalLength) {
      insights.push({
        type: 'content_optimization',
        severity: 'low',
        title: 'Optimal title length identified',
        description: `Titles with ${titleLengthAnalysis.optimalLength} characters show highest engagement`,
        impact: 0.3,
        confidence: 0.7,
        actionable: true,
        recommendations: [
          `Keep notification titles around ${titleLengthAnalysis.optimalLength} characters`,
          'A/B test different title lengths',
          'Use action-oriented language in titles',
          'Personalize titles when possible'
        ],
        metadata: titleLengthAnalysis
      });
    }

    // Analyze emoji usage impact
    const emojiAnalysis = await this.analyzeEmojiUsagePerformance(timeRange);
    if (emojiAnalysis.significant) {
      insights.push({
        type: 'content_optimization',
        severity: 'low',
        title: emojiAnalysis.positive ? 'Emojis improve engagement' : 'Emojis reduce engagement',
        description: `Notifications with emojis have ${emojiAnalysis.impactPercentage}% ${emojiAnalysis.positive ? 'higher' : 'lower'} engagement`,
        impact: 0.25,
        confidence: 0.6,
        actionable: true,
        recommendations: emojiAnalysis.positive ? [
          'Include relevant emojis in notification titles',
          'Test different emoji types for different content',
          'Avoid overusing emojis',
          'Consider cultural appropriateness of emojis'
        ] : [
          'Remove emojis from notification titles',
          'Focus on clear, professional language',
          'Test text-only variations',
          'Consider target audience preferences'
        ],
        metadata: emojiAnalysis
      });
    }

    return insights;
  }

  /**
   * Analyze channel optimization opportunities
   */
  private async analyzeChannelOptimization(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<AnalyticsInsight[]> {
    const insights: AnalyticsInsight[] = [];

    // Find underutilized channels
    const channelUsage = await this.getChannelUsageStats(timeRange);
    const underutilizedChannels = Object.entries(channelUsage)
      .filter(([channel, usage]) => usage.deliveryRate > 0.9 && usage.engagementRate > 0.3 && usage.volume < 100)
      .map(([channel]) => channel);

    if (underutilizedChannels.length > 0) {
      insights.push({
        type: 'channel_optimization',
        severity: 'low',
        title: 'Underutilized high-performing channels detected',
        description: `Channels ${underutilizedChannels.join(', ')} show good performance but low usage`,
        impact: 0.4,
        confidence: 0.75,
        actionable: true,
        recommendations: [
          `Increase usage of ${underutilizedChannels.join(', ')} channels`,
          'Migrate users from low-performing channels',
          'Create channel-specific content strategies',
          'Implement multi-channel campaigns'
        ],
        metadata: {
          underutilizedChannels,
          channelUsage
        }
      });
    }

    return insights;
  }

  /**
   * Start periodic analysis and optimization
   */
  private startPeriodicAnalysis(): void {
    // Run analysis every hour
    setInterval(async () => {
      try {
        await this.performPeriodicAnalysis();
      } catch (error) {
        logger.error('Periodic notification analysis failed', { error });
      }
    }, 60 * 60 * 1000); // 1 hour

    // Run cleanup every day
    setInterval(async () => {
      try {
        await this.cleanupOldAnalyticsData();
      } catch (error) {
        logger.error('Analytics cleanup failed', { error });
      }
    }, 24 * 60 * 60 * 1000); // 24 hours
  }

  /**
   * Perform periodic analysis and generate alerts
   */
  private async performPeriodicAnalysis(): Promise<void> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    // Generate insights for the last hour
    const insights = await this.generateInsights({
      start: oneHourAgo,
      end: now
    });

    // Check for critical issues
    const criticalInsights = insights.filter(insight => 
      insight.severity === 'high' && insight.impact > 0.8
    );

    if (criticalInsights.length > 0) {
      // Send alerts for critical issues
      await this.sendAnalyticsAlerts(criticalInsights);
    }

    // Update cached insights
    this.insightsCache.set('recent', insights);
    this.lastAnalysisTime = Date.now();
  }

  /**
   * Get analytics dashboard data
   */
  async getDashboardData(timeRange?: TimeRange): Promise<NotificationDashboardData> {
    const defaultTimeRange = timeRange || {
      start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
      end: new Date()
    };

    const [
      realTimeMetrics,
      analyticsReport,
      recentInsights
    ] = await Promise.all([
      this.getRealTimeMetrics(),
      this.generateAnalyticsReport(defaultTimeRange),
      this.insightsCache.get('recent') || []
    ]);

    return {
      realTime: realTimeMetrics,
      analytics: analyticsReport,
      insights: recentInsights,
      lastUpdated: new Date()
    };
  }

  // Helper methods for data analysis
  private async updateUserEngagementMetrics(
    userId: string,
    event: NotificationEvent,
    metadata: NotificationEventMetadata
  ): Promise<void> {
    // Implementation for updating user engagement metrics
  }

  private async updateChannelPerformanceMetrics(
    channel: NotificationChannel,
    event: NotificationEvent,
    metadata: NotificationEventMetadata
  ): Promise<void> {
    // Implementation for updating channel performance metrics
  }

  private async storeAnalyticsEvent(
    event: NotificationEvent,
    metadata: NotificationEventMetadata
  ): Promise<void> {
    // Implementation for storing analytics events
  }

  private isSignificantEvent(event: NotificationEvent): boolean {
    return ['delivered', 'failed', 'opened', 'clicked'].includes(event);
  }

  private async generateRealTimeInsights(metadata: NotificationEventMetadata): Promise<void> {
    // Implementation for real-time insights generation
  }

  private async calculateOverviewMetrics(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<NotificationOverviewMetrics> {
    // Implementation for calculating overview metrics
    return {
      totalSent: 0,
      totalDelivered: 0,
      totalOpened: 0,
      totalClicked: 0,
      totalFailed: 0,
      deliveryRate: 0,
      openRate: 0,
      clickRate: 0,
      failureRate: 0
    };
  }

  private async analyzeChannelPerformance(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<ChannelPerformanceAnalysis[]> {
    // Implementation for channel performance analysis
    return [];
  }

  private async analyzeUserEngagement(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<UserEngagementAnalysis> {
    // Implementation for user engagement analysis
    return {
      totalActiveUsers: 0,
      avgEngagementRate: 0,
      topEngagedUsers: [],
      engagementTrends: []
    };
  }

  private async analyzeDeliveryTrends(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<DeliveryTrendAnalysis> {
    // Implementation for delivery trend analysis
    return {
      hourlyTrends: [],
      dailyTrends: [],
      seasonalPatterns: []
    };
  }

  private async analyzeContentPerformance(
    timeRange: TimeRange,
    filters?: AnalyticsFilters
  ): Promise<ContentPerformanceAnalysis> {
    // Implementation for content performance analysis
    return {
      topPerformingContent: [],
      contentCategories: [],
      titleAnalysis: {},
      contentLengthAnalysis: {}
    };
  }

  private async generateRecommendations(insights: AnalyticsInsight[]): Promise<string[]> {
    // Generate actionable recommendations based on insights
    const recommendations = new Set<string>();
    
    insights.forEach(insight => {
      if (insight.actionable && insight.recommendations) {
        insight.recommendations.forEach(rec => recommendations.add(rec));
      }
    });

    return Array.from(recommendations).slice(0, 10);
  }

  private async cacheAnalyticsReport(report: NotificationAnalyticsReport): Promise<void> {
    // Implementation for caching analytics reports
  }

  private async getHourlyEngagementRates(timeRange: TimeRange): Promise<Record<number, number>> {
    // Implementation for getting hourly engagement rates
    return {};
  }

  private async getChannelEngagementRates(timeRange: TimeRange): Promise<Record<string, number>> {
    // Implementation for getting channel engagement rates
    return {};
  }

  private async getDailyEngagementRates(timeRange: TimeRange): Promise<Record<number, number>> {
    // Implementation for getting daily engagement rates
    return {};
  }

  private async analyzeTitleLengthPerformance(timeRange: TimeRange): Promise<any> {
    // Implementation for title length analysis
    return { optimalLength: null };
  }

  private async analyzeEmojiUsagePerformance(timeRange: TimeRange): Promise<any> {
    // Implementation for emoji usage analysis
    return { significant: false };
  }

  private async getChannelUsageStats(timeRange: TimeRange): Promise<Record<string, any>> {
    // Implementation for channel usage statistics
    return {};
  }

  private async getTopPerformingContent(since: Date): Promise<any[]> {
    // Implementation for getting top performing content
    return [];
  }

  private async getSystemHealthMetrics(): Promise<any> {
    // Implementation for system health metrics
    return {};
  }

  private async getActiveAlerts(): Promise<any[]> {
    // Implementation for getting active alerts
    return [];
  }

  private async sendAnalyticsAlerts(insights: AnalyticsInsight[]): Promise<void> {
    // Implementation for sending analytics alerts
  }

  /**
   * Clean up old analytics data
   */
  private async cleanupOldAnalyticsData(): Promise<void> {
    // Clean up old analytics data
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90); // Keep 90 days of data
    
    // Remove old analytics data
    this.analyticsData.forEach((data, key) => {
      if (data.events.length > 0 && data.events[0].timestamp < cutoffDate) {
        this.analyticsData.delete(key);
      }
    });
  }
}

// Type definitions for analytics
interface NotificationAnalyticsData {
  userId: string;
  notificationId: string;
  events: NotificationEventRecord[];
  metadata: Record<string, any>;
}

interface NotificationEventRecord {
  event: NotificationEvent;
  timestamp: Date;
  channel: NotificationChannel;
  metadata: Record<string, any>;
}

interface UserEngagementMetrics {
  userId: string;
  totalNotifications: number;
  totalOpened: number;
  totalClicked: number;
  engagementRate: number;
  preferredChannels: NotificationChannel[];
  lastEngagement: Date;
  engagementTrends: EngagementTrend[];
}

interface ChannelPerformanceMetrics {
  channel: NotificationChannel;
  totalSent: number;
  delivered: number;
  opened: number;
  clicked: number;
  failed: number;
  avgDeliveryTime: number;
  avgResponseTime: number;
  deliveryRate: number;
  engagementRate: number;
  lastUpdated: Date;
  hourlyStats: Map<number, PerformanceStats>;
  dailyStats: Map<string, PerformanceStats>;
}

interface PerformanceStats {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  failed: number;
}

interface AnalyticsInsight {
  type: 'delivery_issue' | 'performance_issue' | 'timing_optimization' | 'channel_optimization' | 'content_optimization';
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  impact: number; // 0-1 scale
  confidence: number; // 0-1 scale
  actionable: boolean;
  recommendations?: string[];
  metadata: Record<string, any>;
}

interface TimeRange {
  start: Date;
  end: Date;
}

interface AnalyticsFilters {
  channels?: NotificationChannel[];
  userIds?: string[];
  tenantIds?: string[];
  notificationTypes?: NotificationType[];
}

interface NotificationAnalyticsReport {
  timeRange: TimeRange;
  filters?: AnalyticsFilters;
  overview: NotificationOverviewMetrics;
  channelPerformance: ChannelPerformanceAnalysis[];
  userEngagement: UserEngagementAnalysis;
  deliveryTrends: DeliveryTrendAnalysis;
  contentPerformance: ContentPerformanceAnalysis;
  insights: AnalyticsInsight[];
  recommendations: string[];
  generatedAt: Date;
  generationTime: number;
}

interface NotificationOverviewMetrics {
  totalSent: number;
  totalDelivered: number;
  totalOpened: number;
  totalClicked: number;
  totalFailed: number;
  deliveryRate: number;
  openRate: number;
  clickRate: number;
  failureRate: number;
}

interface ChannelPerformanceAnalysis {
  channel: NotificationChannel;
  metrics: ChannelPerformanceMetrics;
  trends: PerformanceTrend[];
  insights: string[];
}

interface UserEngagementAnalysis {
  totalActiveUsers: number;
  avgEngagementRate: number;
  topEngagedUsers: UserEngagementSummary[];
  engagementTrends: EngagementTrend[];
}

interface DeliveryTrendAnalysis {
  hourlyTrends: TrendData[];
  dailyTrends: TrendData[];
  seasonalPatterns: SeasonalPattern[];
}

interface ContentPerformanceAnalysis {
  topPerformingContent: ContentPerformanceItem[];
  contentCategories: CategoryPerformance[];
  titleAnalysis: TitleAnalysis;
  contentLengthAnalysis: ContentLengthAnalysis;
}

interface RealTimeNotificationMetrics {
  timestamp: Date;
  ratesPerMinute: {
    sent: number;
    delivered: number;
    opened: number;
    failed: number;
  };
  activeChannels: {
    channel: NotificationChannel;
    deliveryRate: number;
    engagementRate: number;
  }[];
  topContent: any[];
  systemHealth: any;
  alerts: any[];
}

interface NotificationDashboardData {
  realTime: RealTimeNotificationMetrics;
  analytics: NotificationAnalyticsReport;
  insights: AnalyticsInsight[];
  lastUpdated: Date;
}

type NotificationEvent = 'sent' | 'delivered' | 'opened' | 'clicked' | 'failed' | 'bounced' | 'unsubscribed';

interface NotificationEventMetadata {
  userId: string;
  notificationId: string;
  channel: NotificationChannel;
  timestamp?: Date;
  deviceInfo?: any;
  location?: string;
  [key: string]: any;
}

interface EngagementTrend {
  date: Date;
  rate: number;
  volume: number;
}

interface PerformanceTrend {
  date: Date;
  metric: string;
  value: number;
}

interface UserEngagementSummary {
  userId: string;
  engagementRate: number;
  totalNotifications: number;
  lastEngagement: Date;
}

interface TrendData {
  timestamp: Date;
  value: number;
  metric: string;
}

interface SeasonalPattern {
  period: string;
  pattern: string;
  confidence: number;
}

interface ContentPerformanceItem {
  content: string;
  engagementRate: number;
  volume: number;
  category: string;
}

interface CategoryPerformance {
  category: string;
  engagementRate: number;
  volume: number;
  trends: EngagementTrend[];
}

interface TitleAnalysis {
  optimalLength: number;
  lengthPerformance: Record<number, number>;
  commonWords: string[];
  performanceByWords: Record<string, number>;
}

interface ContentLengthAnalysis {
  optimalLength: number;
  lengthPerformance: Record<number, number>;
  readabilityScores: Record<string, number>;
}

/**
 * Get unread notification count - alias for getUnreadNotificationCount
 */
export async function getUnreadCount(userId: string, tenantId?: string): Promise<number> {
  return await getUnreadNotificationCount(userId, tenantId);
}

/**
 * Mark notification as read - alias for markNotificationAsRead
 */
export async function markAsRead(id: string, userId: string, tenantId?: string): Promise<boolean> {
  return await markNotificationAsRead(id, userId, tenantId);
}

/**
 * Mark all notifications as read - alias for markAllNotificationsAsRead
 */
export async function markAllAsRead(userId: string, tenantId?: string): Promise<boolean> {
  return await markAllNotificationsAsRead(userId, tenantId);
}

// Initialize analytics system
const notificationAnalytics = new NotificationAnalytics();

// Export analytics instance
export { notificationAnalytics }; 