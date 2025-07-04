/**
 * Security Monitor Utility
 *
 * Provides real-time security monitoring, threat detection, and automated response
 * for suspicious activities across the multi-tenant platform.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { db } from "../db";
import { loginAttempts } from "../db/schema";
import type { Context } from "hono";

export enum ThreatLevel {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  CRITICAL = "critical",
}

export enum SecurityEventType {
  BRUTE_FORCE_ATTACK = "brute_force_attack",
  CREDENTIAL_STUFFING = "credential_stuffing",
  SUSPICIOUS_LOGIN_PATTERN = "suspicious_login_pattern",
  PRIVILEGE_ESCALATION = "privilege_escalation",
  UNUSUAL_API_USAGE = "unusual_api_usage",
  GEOGRAPHIC_ANOMALY = "geographic_anomaly",
  TIME_ANOMALY = "time_anomaly",
  MULTIPLE_FAILED_MFA = "multiple_failed_mfa",
  ACCOUNT_TAKEOVER = "account_takeover",
  DATA_EXFILTRATION = "data_exfiltration",
  SUSPICIOUS_PERMISSION_REQUESTS = "suspicious_permission_requests",
}

export interface SecurityEvent {
  id: string;
  type: SecurityEventType;
  threatLevel: ThreatLevel;
  userId?: string;
  tenantId?: string;
  ipAddress?: string;
  userAgent?: string;
  location?: {
    country?: string;
    region?: string;
    city?: string;
  };
  context: Record<string, any>;
  timestamp: Date;
  resolved: boolean;
  responseActions: string[];
}

export interface SecurityMetrics {
  totalEvents: number;
  criticalEvents: number;
  highThreatEvents: number;
  blockedIPs: number;
  quarantinedUsers: number;
  averageResponseTime: number;
  eventsByType: Record<SecurityEventType, number>;
  trendingThreats: Array<{
    type: SecurityEventType;
    count: number;
    growthRate: number;
  }>;
}

export class SecurityMonitor {
  private cache = getCache("security");
  private events: Map<string, SecurityEvent> = new Map();
  private blockedIPs = new Set<string>();
  private quarantinedUsers = new Set<string>();
  private suspiciousPatterns = new Map<string, any>();

  // Thresholds for different security events
  private readonly thresholds = {
    bruteForceAttempts: 5,
    bruteForceWindow: 15 * 60 * 1000, // 15 minutes
    credentialStuffingAttempts: 10,
    credentialStuffingWindow: 60 * 60 * 1000, // 1 hour
    suspiciousLoginWindow: 5 * 60 * 1000, // 5 minutes
    geographicDistanceThreshold: 1000, // km
    timeAnomalyThreshold: 2 * 60 * 60 * 1000, // 2 hours from usual time
    apiUsageThreshold: 100, // requests per minute
    permissionRequestThreshold: 20, // requests per hour
    mfaAttemptsThreshold: 3, // failed attempts
  };

  constructor() {
    this.startMonitoring();
    this.loadPersistedData();
  }

  /**
   * Monitor login attempt for suspicious patterns
   */
  async monitorLoginAttempt(
    userId: string,
    success: boolean,
    ipAddress: string,
    userAgent: string,
    location?: { country?: string; region?: string; city?: string },
    tenantId?: string,
  ): Promise<void> {
    const now = Date.now();
    const key = `login:${userId}:${ipAddress}`;

    // Check for brute force attack
    if (!success) {
      await this.checkBruteForceAttack(userId, ipAddress, tenantId);
    }

    // Check for credential stuffing
    await this.checkCredentialStuffing(ipAddress, success);

    // Check for geographic anomaly
    if (success && location) {
      await this.checkGeographicAnomaly(userId, location, tenantId);
    }

    // Check for time-based anomaly
    if (success) {
      await this.checkTimeAnomaly(userId, now, tenantId);
    }

    // Check for suspicious login patterns
    await this.checkSuspiciousLoginPattern(
      userId,
      ipAddress,
      userAgent,
      tenantId,
    );

    // Store login attempt for analysis
    await this.recordLoginAttempt(
      userId,
      success,
      ipAddress,
      userAgent,
      location,
      tenantId,
    );
  }

  /**
   * Monitor API usage for suspicious patterns
   */
  async monitorApiUsage(
    userId: string,
    endpoint: string,
    method: string,
    statusCode: number,
    responseTime: number,
    tenantId?: string,
    context?: Context,
  ): Promise<void> {
    const now = Date.now();
    const key = `api:${userId}:${endpoint}`;

    // Check for unusual API usage patterns
    await this.checkUnusualApiUsage(userId, endpoint, method, now, tenantId);

    // Check for data exfiltration patterns
    if (this.isDataEndpoint(endpoint) && statusCode === 200) {
      await this.checkDataExfiltration(
        userId,
        endpoint,
        responseTime,
        tenantId,
      );
    }

    // Monitor for suspicious permission requests
    if (this.isPermissionEndpoint(endpoint)) {
      await this.checkSuspiciousPermissionRequests(
        userId,
        endpoint,
        now,
        tenantId,
      );
    }
  }

  /**
   * Monitor MFA attempts for suspicious patterns
   */
  async monitorMfaAttempt(
    userId: string,
    success: boolean,
    method: string,
    ipAddress: string,
    tenantId?: string,
  ): Promise<void> {
    if (!success) {
      await this.checkMultipleMfaFailures(userId, ipAddress, method, tenantId);
    }
  }

  /**
   * Monitor permission changes for privilege escalation
   */
  async monitorPermissionChange(
    userId: string,
    targetUserId: string,
    permissionChanges: string[],
    action: "grant" | "revoke",
    tenantId?: string,
  ): Promise<void> {
    // Check for privilege escalation patterns
    if (action === "grant") {
      await this.checkPrivilegeEscalation(
        userId,
        targetUserId,
        permissionChanges,
        tenantId,
      );
    }
  }

  /**
   * Get security metrics and insights
   */
  getSecurityMetrics(tenantId?: string): SecurityMetrics {
    const events = Array.from(this.events.values());
    const filteredEvents = tenantId
      ? events.filter((event) => event.tenantId === tenantId)
      : events;

    const totalEvents = filteredEvents.length;
    const criticalEvents = filteredEvents.filter(
      (e) => e.threatLevel === ThreatLevel.CRITICAL,
    ).length;
    const highThreatEvents = filteredEvents.filter(
      (e) => e.threatLevel === ThreatLevel.HIGH,
    ).length;

    // Count events by type
    const eventsByType = {} as Record<SecurityEventType, number>;
    Object.values(SecurityEventType).forEach((type) => {
      eventsByType[type] = filteredEvents.filter((e) => e.type === type).length;
    });

    // Calculate trending threats (last 24 hours vs previous 24 hours)
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);

    const trendingThreats = Object.values(SecurityEventType)
      .map((type) => {
        const recentCount = filteredEvents.filter(
          (e) => e.type === type && e.timestamp >= oneDayAgo,
        ).length;
        const previousCount = filteredEvents.filter(
          (e) =>
            e.type === type &&
            e.timestamp >= twoDaysAgo &&
            e.timestamp < oneDayAgo,
        ).length;

        const growthRate =
          previousCount > 0 ? (recentCount - previousCount) / previousCount : 0;

        return { type, count: recentCount, growthRate };
      })
      .filter((t) => t.count > 0)
      .sort((a, b) => b.growthRate - a.growthRate);

    return {
      totalEvents,
      criticalEvents,
      highThreatEvents,
      blockedIPs: this.blockedIPs.size,
      quarantinedUsers: this.quarantinedUsers.size,
      averageResponseTime: this.calculateAverageResponseTime(filteredEvents),
      eventsByType,
      trendingThreats,
    };
  }

  /**
   * Get active security events
   */
  getActiveEvents(tenantId?: string): SecurityEvent[] {
    const events = Array.from(this.events.values());
    const filteredEvents = tenantId
      ? events.filter((event) => event.tenantId === tenantId)
      : events;

    return filteredEvents
      .filter((event) => !event.resolved)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Resolve a security event
   */
  async resolveEvent(eventId: string, resolution: string): Promise<void> {
    const event = this.events.get(eventId);
    if (event) {
      event.resolved = true;
      event.responseActions.push(`Resolved: ${resolution}`);
      this.events.set(eventId, event);

      logger.info("Security event resolved", {
        eventId,
        type: event.type,
        threatLevel: event.threatLevel,
        resolution,
      });
    }
  }

  /**
   * Block an IP address
   */
  async blockIP(
    ipAddress: string,
    reason: string,
    duration?: number,
  ): Promise<void> {
    this.blockedIPs.add(ipAddress);

    // Set expiration if duration provided
    if (duration) {
      setTimeout(() => {
        this.blockedIPs.delete(ipAddress);
        logger.info("IP address unblocked", {
          ipAddress,
          reason: "Duration expired",
        });
      }, duration);
    }

    await this.cache.set(
      `blocked:${ipAddress}`,
      { reason, blockedAt: Date.now() },
      duration ? duration / 1000 : 86400,
    );

    logger.warn("IP address blocked", { ipAddress, reason, duration });
  }

  /**
   * Quarantine a user
   */
  async quarantineUser(
    userId: string,
    reason: string,
    duration?: number,
  ): Promise<void> {
    this.quarantinedUsers.add(userId);

    // Set expiration if duration provided
    if (duration) {
      setTimeout(() => {
        this.quarantinedUsers.delete(userId);
        logger.info("User quarantine lifted", {
          userId,
          reason: "Duration expired",
        });
      }, duration);
    }

    await this.cache.set(
      `quarantined:${userId}`,
      { reason, quarantinedAt: Date.now() },
      duration ? duration / 1000 : 86400,
    );

    logger.warn("User quarantined", { userId, reason, duration });
  }

  /**
   * Check if IP is blocked
   */
  isIPBlocked(ipAddress: string): boolean {
    return this.blockedIPs.has(ipAddress);
  }

  /**
   * Check if user is quarantined
   */
  isUserQuarantined(userId: string): boolean {
    return this.quarantinedUsers.has(userId);
  }

  private async checkBruteForceAttack(
    userId: string,
    ipAddress: string,
    tenantId?: string,
  ): Promise<void> {
    const key = `brute_force:${userId}:${ipAddress}`;
    const attempts = (await this.cache.get<number>(key)) || 0;
    const newAttempts = attempts + 1;

    await this.cache.set(
      key,
      newAttempts,
      this.thresholds.bruteForceWindow / 1000,
    );

    if (newAttempts >= this.thresholds.bruteForceAttempts) {
      await this.createSecurityEvent(
        SecurityEventType.BRUTE_FORCE_ATTACK,
        ThreatLevel.HIGH,
        {
          userId,
          ipAddress,
          tenantId,
          context: {
            attempts: newAttempts,
            window: this.thresholds.bruteForceWindow,
          },
        },
      );

      // Automatic response: block IP
      await this.blockIP(
        ipAddress,
        `Brute force attack detected - ${newAttempts} attempts`,
        30 * 60 * 1000,
      );
    }
  }

  private async checkCredentialStuffing(
    ipAddress: string,
    success: boolean,
  ): Promise<void> {
    const key = `credential_stuffing:${ipAddress}`;
    const data = (await this.cache.get<{ attempts: number; successes: number }>(
      key,
    )) || { attempts: 0, successes: 0 };

    data.attempts += 1;
    if (success) data.successes += 1;

    await this.cache.set(
      key,
      data,
      this.thresholds.credentialStuffingWindow / 1000,
    );

    if (
      data.attempts >= this.thresholds.credentialStuffingAttempts &&
      data.successes / data.attempts < 0.1
    ) {
      await this.createSecurityEvent(
        SecurityEventType.CREDENTIAL_STUFFING,
        ThreatLevel.HIGH,
        {
          ipAddress,
          context: {
            attempts: data.attempts,
            successRate: data.successes / data.attempts,
          },
        },
      );

      // Automatic response: block IP
      await this.blockIP(
        ipAddress,
        `Credential stuffing detected - ${data.attempts} attempts`,
        60 * 60 * 1000,
      );
    }
  }

  private async checkGeographicAnomaly(
    userId: string,
    location: { country?: string; region?: string; city?: string },
    tenantId?: string,
  ): Promise<void> {
    const key = `geo_history:${userId}`;
    const history =
      (await this.cache.get<Array<{ location: any; timestamp: number }>>(
        key,
      )) || [];

    // Check if location is significantly different from recent locations
    if (history.length > 0) {
      const recentLocation = history[history.length - 1];
      if (recentLocation) {
        const distance = this.calculateDistance(
          location,
          recentLocation.location,
        );
        const timeDiff = Date.now() - recentLocation.timestamp;

        // If large distance in short time, flag as anomaly
        if (
          distance > this.thresholds.geographicDistanceThreshold &&
          timeDiff < 60 * 60 * 1000
        ) {
          await this.createSecurityEvent(
            SecurityEventType.GEOGRAPHIC_ANOMALY,
            ThreatLevel.MEDIUM,
            {
              userId,
              tenantId,
              context: {
                currentLocation: location,
                previousLocation: recentLocation.location,
                distance,
                timeDiff,
              },
            },
          );
        }
      }
    }

    // Update location history
    history.push({ location, timestamp: Date.now() });
    if (history.length > 10) history.shift(); // Keep last 10 locations

    await this.cache.set(key, history, 7 * 24 * 60 * 60); // 7 days
  }

  private async createSecurityEvent(
    type: SecurityEventType,
    threatLevel: ThreatLevel,
    data: {
      userId?: string;
      tenantId?: string;
      ipAddress?: string;
      userAgent?: string;
      location?: any;
      context: Record<string, any>;
    },
  ): Promise<void> {
    const event: SecurityEvent = {
      id: `sec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      threatLevel,
      userId: data.userId,
      tenantId: data.tenantId,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      location: data.location,
      context: data.context,
      timestamp: new Date(),
      resolved: false,
      responseActions: [],
    };

    this.events.set(event.id, event);

    // Log security event
    logger.warn("Security event detected", {
      eventId: event.id,
      type: event.type,
      threatLevel: event.threatLevel,
      userId: event.userId,
      tenantId: event.tenantId,
      context: event.context,
    });

    // Trigger automatic responses based on threat level
    await this.triggerAutomaticResponse(event);
  }

  private async triggerAutomaticResponse(event: SecurityEvent): Promise<void> {
    const responses: string[] = [];

    switch (event.threatLevel) {
      case ThreatLevel.CRITICAL:
        if (event.userId && event.type === SecurityEventType.ACCOUNT_TAKEOVER) {
          await this.quarantineUser(
            event.userId,
            `Critical security event: ${event.type}`,
            2 * 60 * 60 * 1000,
          );
          responses.push("User quarantined for 2 hours");
        }
        break;

      case ThreatLevel.HIGH:
        if (
          event.ipAddress &&
          [
            SecurityEventType.BRUTE_FORCE_ATTACK,
            SecurityEventType.CREDENTIAL_STUFFING,
          ].includes(event.type)
        ) {
          // IP blocking is handled in specific check methods
          responses.push("IP blocking initiated");
        }
        break;

      case ThreatLevel.MEDIUM:
        // Increase monitoring for medium threats
        responses.push("Enhanced monitoring activated");
        break;
    }

    event.responseActions.push(...responses);
  }

  private calculateDistance(loc1: any, loc2: any): number {
    // Simplified distance calculation - in real implementation, use proper geolocation
    if (!loc1 || !loc2 || !loc1.country || !loc2.country) return 0;

    // If different countries, assume large distance
    if (loc1.country !== loc2.country) return 5000;

    // If different regions, assume medium distance
    if (loc1.region !== loc2.region) return 500;

    // Same region, small distance
    return 50;
  }

  private calculateAverageResponseTime(events: SecurityEvent[]): number {
    const resolvedEvents = events.filter((e) => e.resolved);
    if (resolvedEvents.length === 0) return 0;

    const totalTime = resolvedEvents.reduce((sum, event) => {
      // Simplified - in real implementation, track actual response times
      return sum + 300; // 5 minutes average
    }, 0);

    return totalTime / resolvedEvents.length;
  }

  private isDataEndpoint(endpoint: string): boolean {
    return (
      endpoint.includes("/api/users") ||
      endpoint.includes("/api/export") ||
      endpoint.includes("/api/data")
    );
  }

  private isPermissionEndpoint(endpoint: string): boolean {
    return (
      endpoint.includes("/api/permissions") || endpoint.includes("/api/roles")
    );
  }

  private async checkUnusualApiUsage(
    userId: string,
    endpoint: string,
    method: string,
    timestamp: number,
    tenantId?: string,
  ): Promise<void> {
    const key = `api_usage:${userId}:${endpoint}`;
    const usage = (await this.cache.get<number[]>(key)) || [];

    // Add current timestamp
    usage.push(timestamp);

    // Remove timestamps older than 1 minute
    const oneMinuteAgo = timestamp - 60 * 1000;
    const recentUsage = usage.filter((t) => t > oneMinuteAgo);

    await this.cache.set(key, recentUsage, 60); // 1 minute TTL

    if (recentUsage.length > this.thresholds.apiUsageThreshold) {
      await this.createSecurityEvent(
        SecurityEventType.UNUSUAL_API_USAGE,
        ThreatLevel.MEDIUM,
        {
          userId,
          tenantId,
          context: { endpoint, method, requestsPerMinute: recentUsage.length },
        },
      );
    }
  }

  private async checkDataExfiltration(
    userId: string,
    endpoint: string,
    responseTime: number,
    tenantId?: string,
  ): Promise<void> {
    const key = `data_access:${userId}`;
    const accesses = (await this.cache.get<number[]>(key)) || [];

    accesses.push(Date.now());

    // Keep only last hour of accesses
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recentAccesses = accesses.filter((t) => t > oneHourAgo);

    await this.cache.set(key, recentAccesses, 3600); // 1 hour TTL

    // Check for unusual data access patterns
    if (recentAccesses.length > 50) {
      // 50 data endpoint accesses in an hour
      await this.createSecurityEvent(
        SecurityEventType.DATA_EXFILTRATION,
        ThreatLevel.HIGH,
        {
          userId,
          tenantId,
          context: {
            endpoint,
            accessesPerHour: recentAccesses.length,
            responseTime,
          },
        },
      );
    }
  }

  private async checkSuspiciousPermissionRequests(
    userId: string,
    endpoint: string,
    timestamp: number,
    tenantId?: string,
  ): Promise<void> {
    const key = `permission_requests:${userId}`;
    const requests = (await this.cache.get<number[]>(key)) || [];

    requests.push(timestamp);

    // Remove requests older than 1 hour
    const oneHourAgo = timestamp - 60 * 60 * 1000;
    const recentRequests = requests.filter((t) => t > oneHourAgo);

    await this.cache.set(key, recentRequests, 3600); // 1 hour TTL

    if (recentRequests.length > this.thresholds.permissionRequestThreshold) {
      await this.createSecurityEvent(
        SecurityEventType.SUSPICIOUS_PERMISSION_REQUESTS,
        ThreatLevel.MEDIUM,
        {
          userId,
          tenantId,
          context: { endpoint, requestsPerHour: recentRequests.length },
        },
      );
    }
  }

  private async checkMultipleMfaFailures(
    userId: string,
    ipAddress: string,
    method: string,
    tenantId?: string,
  ): Promise<void> {
    const key = `mfa_failures:${userId}:${ipAddress}`;
    const failures = (await this.cache.get<number>(key)) || 0;
    const newFailures = failures + 1;

    await this.cache.set(key, newFailures, 15 * 60); // 15 minutes TTL

    if (newFailures >= this.thresholds.mfaAttemptsThreshold) {
      await this.createSecurityEvent(
        SecurityEventType.MULTIPLE_FAILED_MFA,
        ThreatLevel.HIGH,
        {
          userId,
          tenantId,
          ipAddress,
          context: { method, failures: newFailures },
        },
      );
    }
  }

  private async checkPrivilegeEscalation(
    userId: string,
    targetUserId: string,
    permissions: string[],
    tenantId?: string,
  ): Promise<void> {
    // Check if user is granting themselves permissions
    if (userId === targetUserId) {
      await this.createSecurityEvent(
        SecurityEventType.PRIVILEGE_ESCALATION,
        ThreatLevel.HIGH,
        {
          userId,
          tenantId,
          context: { targetUserId, permissions, type: "self_grant" },
        },
      );
      return;
    }

    // Check for suspicious permission patterns
    const sensitivePermissions = permissions.filter(
      (p) => p.includes("admin") || p.includes("delete") || p.includes("*"),
    );

    if (sensitivePermissions.length > 0) {
      await this.createSecurityEvent(
        SecurityEventType.PRIVILEGE_ESCALATION,
        ThreatLevel.MEDIUM,
        {
          userId,
          tenantId,
          context: { targetUserId, sensitivePermissions },
        },
      );
    }
  }

  private async checkTimeAnomaly(
    userId: string,
    timestamp: number,
    tenantId?: string,
  ): Promise<void> {
    const key = `login_times:${userId}`;
    const loginTimes = (await this.cache.get<number[]>(key)) || [];

    if (loginTimes.length > 0) {
      // Calculate usual login time (average of last 10 logins)
      const recentLogins = loginTimes.slice(-10);
      const averageTime =
        recentLogins.reduce(
          (sum, time) => sum + (time % (24 * 60 * 60 * 1000)),
          0,
        ) / recentLogins.length;
      const currentTime = timestamp % (24 * 60 * 60 * 1000);

      const timeDiff = Math.abs(currentTime - averageTime);

      if (timeDiff > this.thresholds.timeAnomalyThreshold) {
        await this.createSecurityEvent(
          SecurityEventType.TIME_ANOMALY,
          ThreatLevel.LOW,
          {
            userId,
            tenantId,
            context: { currentTime, averageTime, timeDiff },
          },
        );
      }
    }

    // Update login times history
    loginTimes.push(timestamp);
    if (loginTimes.length > 20) loginTimes.shift();

    await this.cache.set(key, loginTimes, 30 * 24 * 60 * 60); // 30 days
  }

  private async checkSuspiciousLoginPattern(
    userId: string,
    ipAddress: string,
    userAgent: string,
    tenantId?: string,
  ): Promise<void> {
    const key = `login_pattern:${userId}`;
    const patterns =
      (await this.cache.get<
        Array<{ ip: string; ua: string; timestamp: number }>
      >(key)) || [];

    // Check for rapid location changes
    const recentPatterns = patterns.filter(
      (p) => Date.now() - p.timestamp < this.thresholds.suspiciousLoginWindow,
    );
    const uniqueIPs = new Set(recentPatterns.map((p) => p.ip));

    if (uniqueIPs.size > 3) {
      // More than 3 IPs in short time
      await this.createSecurityEvent(
        SecurityEventType.SUSPICIOUS_LOGIN_PATTERN,
        ThreatLevel.MEDIUM,
        {
          userId,
          tenantId,
          context: {
            uniqueIPs: Array.from(uniqueIPs),
            window: this.thresholds.suspiciousLoginWindow,
          },
        },
      );
    }

    // Update pattern history
    patterns.push({ ip: ipAddress, ua: userAgent, timestamp: Date.now() });
    if (patterns.length > 50) patterns.shift();

    await this.cache.set(key, patterns, 24 * 60 * 60); // 24 hours
  }

  private async recordLoginAttempt(
    userId: string,
    success: boolean,
    ipAddress: string,
    userAgent: string,
    location?: any,
    tenantId?: string,
  ): Promise<void> {
    try {
      await db.insert(loginAttempts).values({
        userId,
        success,
        ipAddress,
        userAgent,
        geoCountry: location?.country,
        geoRegion: location?.region,
        geoCity: location?.city,
        tenantId,
      });
    } catch (error) {
      logger.error("Failed to record login attempt", {
        error,
        userId,
        ipAddress,
      });
    }
  }

  private startMonitoring(): void {
    // Clean up old events every hour
    setInterval(
      () => {
        const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;

        for (const [id, event] of this.events.entries()) {
          if (event.timestamp.getTime() < oneDayAgo && event.resolved) {
            this.events.delete(id);
          }
        }
      },
      60 * 60 * 1000,
    );
  }

  private async loadPersistedData(): Promise<void> {
    try {
      // Load blocked IPs from cache
      const blockedIPs = await this.cache.keys("blocked:*");
      blockedIPs.forEach((key) => {
        const ip = key.replace("blocked:", "");
        this.blockedIPs.add(ip);
      });

      // Load quarantined users from cache
      const quarantinedUsers = await this.cache.keys("quarantined:*");
      quarantinedUsers.forEach((key) => {
        const userId = key.replace("quarantined:", "");
        this.quarantinedUsers.add(userId);
      });

      logger.info("Security monitor initialized", {
        blockedIPs: this.blockedIPs.size,
        quarantinedUsers: this.quarantinedUsers.size,
      });
    } catch (error) {
      logger.error("Failed to load persisted security data", { error });
    }
  }
}

// Global instance
export const securityMonitor = new SecurityMonitor();
