import { db } from "../db";
import { loginAttempts } from "../db/schema";
import { eq, and, gt, desc } from "drizzle-orm";
import { logger } from "./observability";
import { env } from "../config/env";

// Risk factors and their weights
const RISK_FACTORS = {
  NEW_IP: 30,
  NEW_DEVICE: 25,
  NEW_LOCATION: 35,
  UNUSUAL_TIME: 15,
  UNUSUAL_FREQUENCY: 20,
  FAILED_ATTEMPTS: 40,
};

// Risk threshold for requiring additional verification
const DEFAULT_RISK_THRESHOLD = 50;

// Get risk threshold from environment or use default
const getRiskThreshold = (): number => {
  return parseInt(env.MFA_RISK_THRESHOLD || String(DEFAULT_RISK_THRESHOLD));
};

interface LoginHistoryEntry {
  userId: string;
  success: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  geoCountry: string | null;
  geoRegion: string | null;
  geoCity: string | null;
  createdAt: Date;
}

/**
 * Calculate login risk score based on various factors
 *
 * @param userId User ID
 * @param ipAddress IP address of the login attempt
 * @param userAgent User agent string
 * @param geoLocation Geographic location data (if available)
 * @returns Risk score and factors that contributed to it
 */
export async function calculateLoginRisk(
  userId: string,
  ipAddress: string,
  userAgent: string,
  geoLocation?: { country?: string; region?: string; city?: string },
): Promise<{ score: number; factors: string[] }> {
  try {
    // Initialize risk score and factors
    let riskScore = 0;
    const riskFactors: string[] = [];

    // Get user's login history
    const loginHistory = await db.query.loginAttempts.findMany({
      where: eq(loginAttempts.userId, userId),
      orderBy: [desc(loginAttempts.createdAt)],
      limit: 10,
    });

    // Check if this is a new IP address
    const knownIps = new Set(
      loginHistory.map((login) => login.ipAddress).filter(Boolean),
    );
    if (ipAddress && !knownIps.has(ipAddress) && knownIps.size > 0) {
      riskScore += RISK_FACTORS.NEW_IP;
      riskFactors.push("Login from new IP address");
    }

    // Check if this is a new device (based on user agent)
    const knownUserAgents = new Set(
      loginHistory.map((login) => login.userAgent).filter(Boolean),
    );
    if (
      userAgent &&
      !knownUserAgents.has(userAgent) &&
      knownUserAgents.size > 0
    ) {
      riskScore += RISK_FACTORS.NEW_DEVICE;
      riskFactors.push("Login from new device");
    }

    // Check if this is a new location
    if (geoLocation?.country && loginHistory.length > 0) {
      const knownLocations = new Set(
        loginHistory
          .filter((login) => login.geoCountry)
          .map((login) => `${login.geoCountry}:${login.geoRegion || ""}`),
      );

      const currentLocation = `${geoLocation.country}:${geoLocation.region || ""}`;

      if (!knownLocations.has(currentLocation) && knownLocations.size > 0) {
        riskScore += RISK_FACTORS.NEW_LOCATION;
        riskFactors.push("Login from new location");
      }
    }

    // Check for unusual login time
    if (loginHistory.length >= 5) {
      const now = new Date();
      const hourOfDay = now.getHours();

      // Calculate the user's typical login hours
      const loginHours = loginHistory.map((login) =>
        new Date(login.createdAt).getHours(),
      );
      const isUnusualTime = !loginHours.some(
        (hour) => Math.abs(hour - hourOfDay) <= 3,
      );

      if (isUnusualTime) {
        riskScore += RISK_FACTORS.UNUSUAL_TIME;
        riskFactors.push("Login at unusual time");
      }
    }

    // Check for unusual login frequency
    if (loginHistory.length >= 2) {
      const now = Date.now();
      const lastLogin = new Date(
        loginHistory[0]?.createdAt || new Date(),
      ).getTime();
      const timeSinceLastLogin = now - lastLogin;

      // Calculate average time between logins
      let totalGap = 0;
      for (let i = 0; i < loginHistory.length - 1; i++) {
        const current = new Date(
          loginHistory[i]?.createdAt || new Date(),
        ).getTime();
        const previous = new Date(
          loginHistory[i + 1]?.createdAt || new Date(),
        ).getTime();
        totalGap += current - previous;
      }

      const avgTimeBetweenLogins = totalGap / (loginHistory.length - 1);

      // If this login is much sooner than usual, flag it
      if (timeSinceLastLogin < avgTimeBetweenLogins * 0.25) {
        riskScore += RISK_FACTORS.UNUSUAL_FREQUENCY;
        riskFactors.push("Unusually frequent login");
      }
    }

    // Check for recent failed login attempts
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);

    const recentFailedAttempts = await db.query.loginAttempts.findMany({
      where: and(
        eq(loginAttempts.userId, userId),
        eq(loginAttempts.success, false),
        gt(loginAttempts.createdAt, oneDayAgo),
      ),
    });

    if (recentFailedAttempts.length >= 3) {
      riskScore += RISK_FACTORS.FAILED_ATTEMPTS;
      riskFactors.push("Multiple recent failed login attempts");
    }

    return { score: riskScore, factors: riskFactors };
  } catch (error) {
    logger.error("Error calculating login risk", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      ipAddress,
    });

    // Return a moderate risk score if there's an error
    return { score: 30, factors: ["Error evaluating risk factors"] };
  }
}

/**
 * Determine if additional verification is required based on risk score
 *
 * @param riskScore The calculated risk score
 * @returns Boolean indicating if additional verification is needed
 */
export function requiresAdditionalVerification(riskScore: number): boolean {
  return riskScore >= getRiskThreshold();
}

/**
 * Record a login attempt for risk analysis
 *
 * @param userId User ID
 * @param success Whether the login was successful
 * @param ipAddress IP address of the login attempt
 * @param userAgent User agent string
 * @param geoLocation Geographic location data (if available)
 */
export async function recordLoginAttempt(
  userId: string,
  success: boolean,
  ipAddress: string,
  userAgent: string,
  geoLocation?: { country?: string; region?: string; city?: string },
): Promise<void> {
  try {
    await db.insert(loginAttempts).values({
      userId,
      success,
      ipAddress,
      userAgent,
      geoCountry: geoLocation?.country || null,
      geoRegion: geoLocation?.region || null,
      geoCity: geoLocation?.city || null,
      createdAt: new Date(),
    });
  } catch (error) {
    logger.error("Error recording login attempt", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      ipAddress,
    });
  }
}
