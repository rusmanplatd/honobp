import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../config/env";
import { logger } from "./observability";
import { getCache } from "./cache";
import { db } from "../db";
import { userSessions, loginAttempts } from "../db/schema";
import { eq, and, gt, desc } from "drizzle-orm";
import { ulid } from "ulid";
import type { User } from "../db/schema";

// Session and token configuration
const SESSION_CONFIG = {
  accessTokenTTL: 15 * 60, // 15 minutes
  refreshTokenTTL: 7 * 24 * 60 * 60, // 7 days
  sessionTTL: 30 * 24 * 60 * 60, // 30 days
  maxConcurrentSessions: 5,
  tokenRotationThreshold: 5 * 60, // 5 minutes before expiry
  suspiciousActivityThreshold: 10, // failed attempts before flagging
};

// JWT secret as Uint8Array for jose library
const JWT_SECRET = new TextEncoder().encode(env.JWT_SECRET);

export interface SessionData {
  sessionId: string;
  userId: string;
  email: string;
  tenantId?: string;
  deviceInfo: DeviceInfo;
  securityContext: SecurityContext;
  createdAt: Date;
  lastActivity: Date;
  issuedTokens: number;
}

export interface DeviceInfo {
  fingerprint: string;
  userAgent: string;
  ipAddress: string;
  platform?: string;
  browser?: string;
  version?: string;
  isMobile: boolean;
  location?: {
    country?: string;
    region?: string;
    city?: string;
  };
}

export interface SecurityContext {
  riskScore: number;
  trustLevel: "low" | "medium" | "high";
  mfaVerified: boolean;
  lastMfaVerification?: Date;
  suspiciousActivity: boolean;
  failedAttempts: number;
  flags: string[];
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: "Bearer";
}

export interface TokenPayload {
  sub: string; // user ID
  email: string;
  sessionId: string;
  tenantId?: string;
  deviceFingerprint: string;
  iat: number;
  exp: number;
  type: "access" | "refresh";
  securityContext: SecurityContext;
}

// Session Analytics and Management
export class SessionManager {
  private cache = getCache("sessions");
  private activeSessions = new Map<string, SessionData>();
  private deviceSessions = new Map<string, Set<string>>(); // deviceFingerprint -> sessionIds
  private userSessions = new Map<string, Set<string>>(); // userId -> sessionIds
  private suspiciousDevices = new Set<string>();

  constructor() {
    this.startSessionCleanup();
    this.loadActiveSessions();
  }

  /**
   * Create a new session with advanced security features
   */
  async createSession(
    user: { id: string; email: string; tenantId?: string },
    deviceInfo: DeviceInfo,
    securityContext: Partial<SecurityContext> = {},
  ): Promise<{ session: SessionData; tokens: TokenPair }> {
    const sessionId = ulid();

    // Analyze device and user patterns
    const enhancedSecurityContext = await this.analyzeSecurityContext(
      user.id,
      deviceInfo,
      securityContext,
    );

    // Check for session limits
    await this.enforceSessionLimits(user.id, deviceInfo.fingerprint);

    // Create session data
    const session: SessionData = {
      sessionId,
      userId: user.id,
      email: user.email,
      tenantId: user.tenantId,
      deviceInfo,
      securityContext: enhancedSecurityContext,
      createdAt: new Date(),
      lastActivity: new Date(),
      issuedTokens: 0,
    };

    // Generate token pair
    const tokens = await this.generateTokenPair(session);

    // Store session
    await this.storeSession(session);

    // Track session analytics
    await this.trackSessionCreation(session);

    logger.info("New session created", {
      sessionId,
      userId: user.id,
      deviceFingerprint: deviceInfo.fingerprint,
      riskScore: enhancedSecurityContext.riskScore,
      trustLevel: enhancedSecurityContext.trustLevel,
    });

    return { session, tokens };
  }

  /**
   * Refresh session tokens
   */
  async refreshTokens(
    refreshToken: string,
    deviceInfo: DeviceInfo,
  ): Promise<TokenPair | null> {
    try {
      const payload = await this.verifyToken(refreshToken, "refresh");
      if (!payload) return null;

      // Get session
      const session = await this.getSession(payload.sessionId);
      if (!session) return null;

      // Validate session security
      if (!this.validateSessionSecurity(session, deviceInfo, payload)) {
        return null;
      }

      // Update session activity
      session.lastActivity = new Date();
      session.issuedTokens++;

      // Generate new token pair
      const tokens = await this.generateTokenPair(session);

      // Update session
      await this.updateSession(session);

      return tokens;
    } catch (error) {
      logger.error("Token refresh failed", { error });
      return null;
    }
  }

  /**
   * Refresh session with new tokens
   */
  async refreshSession(
    userId: string,
    refreshToken: string,
    deviceInfo: DeviceInfo,
  ): Promise<{
    success: boolean;
    token?: string;
    refreshToken?: string;
    message?: string;
  }> {
    try {
      const payload = await this.verifyToken(refreshToken, "refresh");
      if (!payload) {
        return { success: false, message: "Invalid refresh token" };
      }

      // Verify user ID matches
      if (payload.sub !== userId) {
        return { success: false, message: "User ID mismatch" };
      }

      // Get session
      const session = await this.getSession(payload.sessionId);
      if (!session) {
        return { success: false, message: "Session not found" };
      }

      // Validate session security
      if (!this.validateSessionSecurity(session, deviceInfo, payload)) {
        return {
          success: false,
          message: "Session security validation failed",
        };
      }

      // Update session activity
      session.lastActivity = new Date();
      session.issuedTokens++;

      // Generate new token pair
      const tokens = await this.generateTokenPair(session);

      // Update session
      await this.updateSession(session);

      logger.info("Session refreshed successfully", {
        sessionId: session.sessionId,
        userId: session.userId,
        deviceFingerprint: deviceInfo.fingerprint,
      });

      return {
        success: true,
        token: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    } catch (error) {
      logger.error("Session refresh failed", { error, userId });
      return { success: false, message: "Session refresh failed" };
    }
  }

  /**
   * Verify and validate access token
   */
  async verifyAccessToken(
    token: string,
    deviceInfo?: DeviceInfo,
  ): Promise<TokenPayload | null> {
    try {
      const payload = await this.verifyToken(token, "access");
      if (!payload) return null;

      // Get session for additional validation
      const session = await this.getSession(payload.sessionId);
      if (!session) return null;

      // Device fingerprint validation
      if (deviceInfo && payload.deviceFingerprint !== deviceInfo.fingerprint) {
        logger.warn("Device fingerprint mismatch", {
          sessionId: payload.sessionId,
          expected: payload.deviceFingerprint,
          received: deviceInfo.fingerprint,
        });
        return null;
      }

      // Update last activity
      session.lastActivity = new Date();
      await this.updateSession(session);

      return payload;
    } catch (error) {
      logger.error("Access token verification failed", { error });
      return null;
    }
  }

  /**
   * Terminate a specific session
   */
  async terminateSession(
    sessionId: string,
    reason: string = "user_logout",
  ): Promise<boolean> {
    try {
      const session = await this.getSession(sessionId);
      if (!session) return false;

      // Remove from all tracking maps
      this.activeSessions.delete(sessionId);

      const userSessionSet = this.userSessions.get(session.userId);
      if (userSessionSet) {
        userSessionSet.delete(sessionId);
        if (userSessionSet.size === 0) {
          this.userSessions.delete(session.userId);
        }
      }

      const deviceSessionSet = this.deviceSessions.get(
        session.deviceInfo.fingerprint,
      );
      if (deviceSessionSet) {
        deviceSessionSet.delete(sessionId);
        if (deviceSessionSet.size === 0) {
          this.deviceSessions.delete(session.deviceInfo.fingerprint);
        }
      }

      // Remove from cache and database
      await this.cache.delete(`session:${sessionId}`);
      await db
        .delete(userSessions)
        .where(eq(userSessions.sessionId, sessionId));

      // Track session termination
      await this.trackSessionTermination(session, reason);

      logger.info("Session terminated", {
        sessionId,
        userId: session.userId,
        reason,
      });

      return true;
    } catch (error) {
      logger.error("Session termination failed", { sessionId, error });
      return false;
    }
  }

  /**
   * Terminate all sessions for a user
   */
  async terminateAllUserSessions(
    userId: string,
    excludeSessionId?: string,
  ): Promise<number> {
    const userSessionSet = this.userSessions.get(userId) || new Set();
    let terminatedCount = 0;

    for (const sessionId of userSessionSet) {
      if (sessionId !== excludeSessionId) {
        const success = await this.terminateSession(
          sessionId,
          "all_sessions_terminated",
        );
        if (success) terminatedCount++;
      }
    }

    return terminatedCount;
  }

  /**
   * Get session analytics for a user
   */
  async getUserSessionAnalytics(userId: string): Promise<SessionAnalytics> {
    const userSessionSet = this.userSessions.get(userId) || new Set();
    const sessions = await Promise.all(
      Array.from(userSessionSet).map((id) => this.getSession(id)),
    );

    const activeSessions = sessions.filter(Boolean) as SessionData[];

    return this.calculateSessionAnalytics(activeSessions);
  }

  /**
   * Get global session analytics
   */
  async getGlobalSessionAnalytics(): Promise<GlobalSessionAnalytics> {
    const allSessions = Array.from(this.activeSessions.values());

    return {
      totalActiveSessions: allSessions.length,
      uniqueUsers: new Set(allSessions.map((s) => s.userId)).size,
      uniqueDevices: new Set(allSessions.map((s) => s.deviceInfo.fingerprint))
        .size,
      averageSessionDuration: this.calculateAverageSessionDuration(allSessions),
      sessionsByTrustLevel: this.groupSessionsByTrustLevel(allSessions),
      sessionsByPlatform: this.groupSessionsByPlatform(allSessions),
      suspiciousSessionsCount: allSessions.filter(
        (s) => s.securityContext.suspiciousActivity,
      ).length,
      highRiskSessionsCount: allSessions.filter(
        (s) => s.securityContext.riskScore > 70,
      ).length,
      mfaVerifiedSessions: allSessions.filter(
        (s) => s.securityContext.mfaVerified,
      ).length,
      lastUpdated: new Date(),
    };
  }

  /**
   * Detect and handle suspicious session activity
   */
  async detectSuspiciousActivity(sessionId: string): Promise<SecurityAlert[]> {
    const session = await this.getSession(sessionId);
    if (!session) return [];

    const alerts: SecurityAlert[] = [];

    // Check for concurrent sessions from different locations
    const userSessions = await this.getUserActiveSessions(session.userId);
    const locations = userSessions
      .map((s) => s.deviceInfo.location)
      .filter(Boolean);

    if (locations.length > 1) {
      const distances = this.calculateLocationDistances(locations);
      if (distances.some((d) => d > 1000)) {
        // 1000km threshold
        alerts.push({
          type: "concurrent_distant_sessions",
          severity: "high",
          description: "Multiple active sessions from distant locations",
          sessionId,
          data: { locations, distances },
        });
      }
    }

    // Check for rapid token generation
    if (session.issuedTokens > 20) {
      alerts.push({
        type: "excessive_token_generation",
        severity: "medium",
        description: "Unusually high number of token refreshes",
        sessionId,
        data: { tokenCount: session.issuedTokens },
      });
    }

    // Check for device fingerprint anomalies
    if (this.suspiciousDevices.has(session.deviceInfo.fingerprint)) {
      alerts.push({
        type: "suspicious_device",
        severity: "high",
        description: "Session from flagged suspicious device",
        sessionId,
        data: { deviceFingerprint: session.deviceInfo.fingerprint },
      });
    }

    return alerts;
  }

  /**
   * Generate device fingerprint from request info
   */
  generateDeviceFingerprint(
    userAgent: string,
    ipAddress: string,
    additionalData?: Record<string, any>,
  ): string {
    const data = {
      userAgent,
      ipAddress,
      ...additionalData,
    };

    return Buffer.from(JSON.stringify(data)).toString("base64");
  }

  /**
   * Parse user agent to extract device information
   */
  parseUserAgent(userAgent: string): Partial<DeviceInfo> {
    // Simple user agent parsing (in production, use a proper library like ua-parser-js)
    const isMobile = /Mobile|Android|iPhone|iPad/.test(userAgent);
    const browser = userAgent.match(
      /(Chrome|Firefox|Safari|Edge)\/[\d.]+/,
    )?.[1];
    const platform = userAgent.match(/(Windows|Mac|Linux|Android|iOS)/)?.[1];

    return {
      userAgent,
      isMobile,
      browser,
      platform,
    };
  }

  // Private helper methods
  private async generateTokenPair(session: SessionData): Promise<TokenPair> {
    const now = Math.floor(Date.now() / 1000);

    const basePayload = {
      sub: session.userId,
      email: session.email,
      sessionId: session.sessionId,
      tenantId: session.tenantId,
      deviceFingerprint: session.deviceInfo.fingerprint,
      securityContext: session.securityContext,
      iat: now,
    };

    const accessToken = await this.signToken({
      ...basePayload,
      type: "access",
      exp: now + SESSION_CONFIG.accessTokenTTL,
    });

    const refreshToken = await this.signToken({
      ...basePayload,
      type: "refresh",
      exp: now + SESSION_CONFIG.refreshTokenTTL,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: SESSION_CONFIG.accessTokenTTL,
      tokenType: "Bearer",
    };
  }

  private async signToken(payload: any): Promise<string> {
    return await new SignJWT(payload)
      .setProtectedHeader({ alg: "HS256" })
      .sign(JWT_SECRET);
  }

  private async verifyToken(
    token: string,
    expectedType: "access" | "refresh",
  ): Promise<TokenPayload | null> {
    try {
      const { payload } = await jwtVerify(token, JWT_SECRET);

      if (payload.type !== expectedType) {
        return null;
      }

      return payload as unknown as TokenPayload;
    } catch (error) {
      return null;
    }
  }

  private async analyzeSecurityContext(
    userId: string,
    deviceInfo: DeviceInfo,
    provided: Partial<SecurityContext>,
  ): Promise<SecurityContext> {
    // Calculate risk score based on various factors
    let riskScore = 0;
    const flags: string[] = [];

    // New device check
    const knownDevices = await this.getUserKnownDevices(userId);
    if (!knownDevices.includes(deviceInfo.fingerprint)) {
      riskScore += 20;
      flags.push("new_device");
    }

    // Suspicious device check
    if (this.suspiciousDevices.has(deviceInfo.fingerprint)) {
      riskScore += 50;
      flags.push("suspicious_device");
    }

    // IP reputation check (simplified)
    if (await this.isHighRiskIP(deviceInfo.ipAddress)) {
      riskScore += 30;
      flags.push("high_risk_ip");
    }

    // Time-based analysis
    const hour = new Date().getHours();
    if (hour < 6 || hour > 22) {
      riskScore += 10;
      flags.push("unusual_time");
    }

    // Determine trust level
    let trustLevel: "low" | "medium" | "high" = "medium";
    if (riskScore > 70) trustLevel = "low";
    else if (riskScore < 30) trustLevel = "high";

    return {
      riskScore,
      trustLevel,
      mfaVerified: provided.mfaVerified || false,
      lastMfaVerification: provided.lastMfaVerification,
      suspiciousActivity: riskScore > 60,
      failedAttempts: provided.failedAttempts || 0,
      flags,
    };
  }

  private async storeSession(session: SessionData): Promise<void> {
    // Store in memory
    this.activeSessions.set(session.sessionId, session);

    // Track by user
    if (!this.userSessions.has(session.userId)) {
      this.userSessions.set(session.userId, new Set());
    }
    this.userSessions.get(session.userId)!.add(session.sessionId);

    // Track by device
    if (!this.deviceSessions.has(session.deviceInfo.fingerprint)) {
      this.deviceSessions.set(session.deviceInfo.fingerprint, new Set());
    }
    this.deviceSessions
      .get(session.deviceInfo.fingerprint)!
      .add(session.sessionId);

    // Store in cache
    await this.cache.set(
      `session:${session.sessionId}`,
      session,
      SESSION_CONFIG.sessionTTL,
    );

    // Store in database
    await db.insert(userSessions).values({
      sessionId: session.sessionId,
      userId: session.userId,
      deviceFingerprint: session.deviceInfo.fingerprint,
      ipAddress: session.deviceInfo.ipAddress,
      userAgent: session.deviceInfo.userAgent,
      createdAt: session.createdAt,
      lastActivity: session.lastActivity,
      expiresAt: new Date(Date.now() + SESSION_CONFIG.sessionTTL * 1000),
    });
  }

  async getSession(sessionId: string): Promise<SessionData | null> {
    // Try memory first
    let session = this.activeSessions.get(sessionId);
    if (session) return session;

    // Try cache
    session = await this.cache.get(`session:${sessionId}`);
    if (session) {
      this.activeSessions.set(sessionId, session);
      return session;
    }

    return null;
  }

  private async updateSession(session: SessionData): Promise<void> {
    this.activeSessions.set(session.sessionId, session);
    await this.cache.set(
      `session:${session.sessionId}`,
      session,
      SESSION_CONFIG.sessionTTL,
    );
  }

  private validateSessionSecurity(
    session: SessionData,
    deviceInfo: DeviceInfo,
    payload: TokenPayload,
  ): boolean {
    // Device fingerprint validation
    if (payload.deviceFingerprint !== deviceInfo.fingerprint) {
      return false;
    }

    // Session expiry check
    if (
      Date.now() >
      session.createdAt.getTime() + SESSION_CONFIG.sessionTTL * 1000
    ) {
      return false;
    }

    // Suspicious activity check
    if (
      session.securityContext.suspiciousActivity &&
      !session.securityContext.mfaVerified
    ) {
      return false;
    }

    return true;
  }

  private async enforceSessionLimits(
    userId: string,
    deviceFingerprint: string,
  ): Promise<void> {
    const userSessionSet = this.userSessions.get(userId);
    if (!userSessionSet) return;

    // If user has too many sessions, terminate oldest ones
    if (userSessionSet.size >= SESSION_CONFIG.maxConcurrentSessions) {
      const sessions = await Promise.all(
        Array.from(userSessionSet).map((id) => this.getSession(id)),
      );

      const validSessions = sessions.filter(Boolean) as SessionData[];
      validSessions.sort(
        (a, b) => a.lastActivity.getTime() - b.lastActivity.getTime(),
      );

      // Terminate oldest sessions
      const toTerminate = validSessions.slice(
        0,
        validSessions.length - SESSION_CONFIG.maxConcurrentSessions + 1,
      );
      for (const session of toTerminate) {
        await this.terminateSession(
          session.sessionId,
          "session_limit_exceeded",
        );
      }
    }
  }

  private async getUserKnownDevices(userId: string): Promise<string[]> {
    // Get known devices from recent successful logins
    const recentLogins = await db.query.loginAttempts.findMany({
      where: and(
        eq(loginAttempts.userId, userId),
        eq(loginAttempts.success, true),
        gt(
          loginAttempts.createdAt,
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        ), // Last 30 days
      ),
      orderBy: [desc(loginAttempts.createdAt)],
      limit: 50,
    });

    return [
      ...new Set(
        recentLogins.map((login) =>
          this.generateDeviceFingerprint(
            login.userAgent || "",
            login.ipAddress || "",
          ),
        ),
      ),
    ];
  }

  private async isHighRiskIP(ipAddress: string): Promise<boolean> {
    // Simplified IP risk check (in production, use threat intelligence APIs)
    const highRiskRanges = ["10.0.0.0/8", "192.168.0.0/16"]; // Example private ranges
    return false; // Placeholder
  }

  async getUserActiveSessions(userId: string): Promise<SessionData[]> {
    const sessionIds = this.userSessions.get(userId) || new Set();
    const sessions = await Promise.all(
      Array.from(sessionIds).map((id) => this.getSession(id)),
    );
    return sessions.filter(Boolean) as SessionData[];
  }

  private calculateLocationDistances(
    locations: Array<{
      latitude?: number;
      longitude?: number;
      timestamp: Date;
      sessionId: string;
    }>,
  ): number[] {
    // Filter out locations without coordinates
    const validLocations = locations.filter(
      (loc) =>
        typeof loc.latitude === "number" && typeof loc.longitude === "number",
    );

    if (validLocations.length < 2) {
      return []; // Need at least 2 points to calculate distances
    }

    // Sort locations by timestamp
    validLocations.sort(
      (a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
    );

    // Calculate distances between consecutive points using Haversine formula
    const distances: number[] = [];

    for (let i = 1; i < validLocations.length; i++) {
      const prevLoc = validLocations[i - 1];
      const currLoc = validLocations[i];

      const distance = this.calculateHaversineDistance(
        prevLoc.latitude!,
        prevLoc.longitude!,
        currLoc.latitude!,
        currLoc.longitude!,
      );

      distances.push(distance);
    }

    return distances;
  }

  /**
   * Calculate distance between two points using the Haversine formula
   * Returns distance in kilometers
   */
  private calculateHaversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return distance;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private calculateSessionAnalytics(sessions: SessionData[]): SessionAnalytics {
    const now = Date.now();
    const durations = sessions.map((s) => now - s.createdAt.getTime());

    return {
      totalSessions: sessions.length,
      averageDuration:
        durations.reduce((a, b) => a + b, 0) / durations.length || 0,
      longestSession: Math.max(...durations, 0),
      shortestSession:
        Math.min(...durations, Infinity) === Infinity
          ? 0
          : Math.min(...durations),
      sessionsByDevice: this.groupBy(
        sessions,
        (s) => s.deviceInfo.platform || "unknown",
      ),
      sessionsByTrustLevel: this.groupBy(
        sessions,
        (s) => s.securityContext.trustLevel,
      ),
      mfaVerifiedSessions: sessions.filter((s) => s.securityContext.mfaVerified)
        .length,
      suspiciousSessions: sessions.filter(
        (s) => s.securityContext.suspiciousActivity,
      ).length,
    };
  }

  private calculateAverageSessionDuration(sessions: SessionData[]): number {
    if (sessions.length === 0) return 0;
    const now = Date.now();
    const durations = sessions.map((s) => now - s.createdAt.getTime());
    return durations.reduce((a, b) => a + b, 0) / durations.length;
  }

  private groupSessionsByTrustLevel(
    sessions: SessionData[],
  ): Record<string, number> {
    return this.groupBy(sessions, (s) => s.securityContext.trustLevel);
  }

  private groupSessionsByPlatform(
    sessions: SessionData[],
  ): Record<string, number> {
    return this.groupBy(sessions, (s) => s.deviceInfo.platform || "unknown");
  }

  private groupBy<T>(
    array: T[],
    keyFn: (item: T) => string,
  ): Record<string, number> {
    return array.reduce(
      (acc, item) => {
        const key = keyFn(item);
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
  }

  private async trackSessionCreation(session: SessionData): Promise<void> {
    // Track session creation metrics
    logger.info("Session analytics: creation", {
      sessionId: session.sessionId,
      userId: session.userId,
      devicePlatform: session.deviceInfo.platform,
      trustLevel: session.securityContext.trustLevel,
      riskScore: session.securityContext.riskScore,
    });
  }

  private async trackSessionTermination(
    session: SessionData,
    reason: string,
  ): Promise<void> {
    const duration = Date.now() - session.createdAt.getTime();
    logger.info("Session analytics: termination", {
      sessionId: session.sessionId,
      userId: session.userId,
      reason,
      duration,
      tokensIssued: session.issuedTokens,
    });
  }

  private startSessionCleanup(): void {
    // Clean up expired sessions every hour
    setInterval(
      async () => {
        try {
          await this.cleanupExpiredSessions();
        } catch (error) {
          logger.error("Session cleanup failed", { error });
        }
      },
      60 * 60 * 1000,
    ); // 1 hour
  }

  private async cleanupExpiredSessions(): Promise<void> {
    const now = Date.now();
    const expiredSessions: string[] = [];

    for (const [sessionId, session] of this.activeSessions) {
      const sessionAge = now - session.createdAt.getTime();
      if (sessionAge > SESSION_CONFIG.sessionTTL * 1000) {
        expiredSessions.push(sessionId);
      }
    }

    for (const sessionId of expiredSessions) {
      await this.terminateSession(sessionId, "expired");
    }

    logger.info("Session cleanup completed", {
      expiredSessions: expiredSessions.length,
      activeSessions: this.activeSessions.size,
    });
  }

  private async loadActiveSessions(): Promise<void> {
    // Load active sessions from database on startup
    try {
      const dbSessions = await db.query.userSessions.findMany({
        where: gt(userSessions.expiresAt, new Date()),
      });

      logger.info("Loaded active sessions from database", {
        count: dbSessions.length,
      });
    } catch (error) {
      logger.error("Failed to load active sessions", { error });
    }
  }
}

// Type definitions
export interface SessionAnalytics {
  totalSessions: number;
  averageDuration: number;
  longestSession: number;
  shortestSession: number;
  sessionsByDevice: Record<string, number>;
  sessionsByTrustLevel: Record<string, number>;
  mfaVerifiedSessions: number;
  suspiciousSessions: number;
}

export interface GlobalSessionAnalytics {
  totalActiveSessions: number;
  uniqueUsers: number;
  uniqueDevices: number;
  averageSessionDuration: number;
  sessionsByTrustLevel: Record<string, number>;
  sessionsByPlatform: Record<string, number>;
  suspiciousSessionsCount: number;
  highRiskSessionsCount: number;
  mfaVerifiedSessions: number;
  lastUpdated: Date;
}

export interface SecurityAlert {
  type: string;
  severity: "low" | "medium" | "high" | "critical";
  description: string;
  sessionId: string;
  data: Record<string, any>;
}

// Initialize session manager
const sessionManager = new SessionManager();

// Legacy functions for backward compatibility
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 12; // Increased from 10 for better security
  return bcrypt.hash(password, saltRounds);
}

export async function comparePassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function extractTokenFromHeader(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.substring(7);
}

// Export session manager instance
export { sessionManager };
