import { SignJWT, jwtVerify } from "jose";
import type { Context } from "hono";
import { env } from "../config/env";
import { logger } from "./observability";
import { db } from "../db";
import { refreshTokens, tokenBlacklist, userTenants } from "../db/schema";
import { eq, and, gt, lt } from "drizzle-orm";
import { nanoid } from "nanoid";

const JWT_SECRET = new TextEncoder().encode(env.JWT_SECRET);
const JWT_ISSUER = env.JWT_ISSUER;
const JWT_AUDIENCE = env.JWT_AUDIENCE;
const JWT_EXPIRES_IN = env.JWT_EXPIRES_IN;
const JWT_REFRESH_EXPIRES_IN = env.JWT_REFRESH_EXPIRES_IN;

/**
 * JWT payload interface
 */
export interface JWTPayload {
  sub: string;
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  iat?: number;
  jti?: string;
  email?: string;
  tenantIds?: string[];
  primaryTenantId?: string | null;
  currentTenantId?: string | null;
  roles?: string[];
  permissions?: string[];
  [key: string]: unknown;
}

/**
 * Generate a JWT access token
 */
export async function generateToken(
  userId: string,
  email: string,
  options: {
    tenantId?: string;
    tenantIds?: string[];
    primaryTenantId?: string;
    roles?: string[];
    permissions?: string[];
    expiresIn?: string;
    rememberMe?: boolean;
  } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  // Use longer expiry if rememberMe is true
  const expiresIn = options.rememberMe
    ? "7d"
    : options.expiresIn || JWT_EXPIRES_IN;
  const exp = now + parseDuration(expiresIn);

  // Generate a unique token ID (jti)
  const jti = nanoid();

  // If tenantIds are not provided but tenantId is, use it as the only tenant
  let tenantIds = options.tenantIds || [];
  let primaryTenantId = options.primaryTenantId || null;
  let currentTenantId = options.tenantId || null;

  // If no tenant information is provided, fetch from database
  if (tenantIds.length === 0 && !primaryTenantId) {
    try {
      const userTenantsList = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
        })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));

      tenantIds = userTenantsList.map((ut) => ut.tenantId);

      const primaryTenant = userTenantsList.find((ut) => ut.isPrimary);
      if (primaryTenant) {
        primaryTenantId = primaryTenant.tenantId;
      }

      // If a specific tenant is requested and it's in the user's tenants, set it as current
      if (options.tenantId && tenantIds.includes(options.tenantId)) {
        currentTenantId = options.tenantId;
      } else if (primaryTenantId) {
        // Otherwise use the primary tenant as current
        currentTenantId = primaryTenantId;
      }
    } catch (error) {
      logger.error("Error fetching user tenants for token generation", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
    }
  }

  // Create the payload without the 'sub' field first
  const payload = {
    email,
    tenantIds,
    primaryTenantId,
    currentTenantId,
    roles: options.roles || [],
    permissions: options.permissions || [],
  };

  // Then use the SignJWT methods to set the standard claims
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(now)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setExpirationTime(exp)
    .setSubject(userId)
    .setJti(jti)
    .sign(JWT_SECRET);

  return token;
}

/**
 * Create a JWT token (alias for generateToken)
 */
export async function createJWT(payload: {
  sub: string;
  email: string;
  tenantId?: string;
  tenantIds?: string[];
  primaryTenantId?: string;
  roles?: string[];
  permissions?: string[];
  expiresIn?: string;
  rememberMe?: boolean;
}): Promise<string> {
  return generateToken(payload.sub, payload.email, {
    tenantId: payload.tenantId,
    tenantIds: payload.tenantIds,
    primaryTenantId: payload.primaryTenantId,
    roles: payload.roles,
    permissions: payload.permissions,
    expiresIn: payload.expiresIn,
    rememberMe: payload.rememberMe,
  });
}

/**
 * Verify a JWT token (alias for verifyToken)
 */
export async function verifyJWT(token: string): Promise<JWTPayload | null> {
  return verifyToken(token);
}

/**
 * Verify a JWT token
 */
export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    // Note: We don't check the blacklist here to avoid circular dependencies
    // Blacklist checks should be done separately when needed

    const { payload } = await jwtVerify(token, JWT_SECRET, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    return payload as JWTPayload;
  } catch (error) {
    logger.error("JWT verification error:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

/**
 * Generate a refresh token
 */
export async function generateRefreshToken(
  userId: string,
  ipAddress?: string,
  options: {
    family?: string;
    expiresIn?: string;
    rememberMe?: boolean;
  } = {},
): Promise<{ token: string; expiresAt: Date; family: string }> {
  // Generate a random token
  const token = nanoid(64);

  // Use longer expiry if rememberMe is true
  const expiresIn = options.rememberMe
    ? "30d"
    : options.expiresIn || JWT_REFRESH_EXPIRES_IN;

  // Calculate expiry date
  const expiresAt = new Date(Date.now() + parseDuration(expiresIn) * 1000);

  // Use provided family or create a new one
  const family = options.family || nanoid(32);

  // Store the refresh token in the database
  await db.insert(refreshTokens).values({
    token,
    userId,
    expiresAt,
    family,
    createdByIp: ipAddress || null,
  });

  return { token, expiresAt, family };
}

/**
 * Verify a refresh token
 */
export async function verifyRefreshToken(
  token: string,
  ipAddress?: string,
): Promise<{ userId: string; family: string } | null> {
  try {
    // Find the token in the database
    const result = await db.query.refreshTokens.findFirst({
      where: and(
        eq(refreshTokens.token, token),
        eq(refreshTokens.isRevoked, false),
        gt(refreshTokens.expiresAt, new Date()),
      ),
    });

    if (!result) {
      return null;
    }

    return {
      userId: result.userId,
      family: result.family,
    };
  } catch (error) {
    logger.error("Refresh token verification error:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

/**
 * Rotate a refresh token
 * This method implements token rotation security pattern:
 * 1. When a refresh token is used, it is invalidated
 * 2. A new refresh token is issued
 * 3. If a previously invalidated token is used, all tokens in the family are revoked
 */
export async function rotateRefreshToken(
  oldToken: string,
  userId: string,
  ipAddress?: string,
  options: {
    expiresIn?: string;
    rememberMe?: boolean;
  } = {},
): Promise<{ token: string; expiresAt: Date; family: string } | null> {
  try {
    // Find the token in the database
    const existingToken = await db.query.refreshTokens.findFirst({
      where: eq(refreshTokens.token, oldToken),
    });

    if (!existingToken) {
      return null;
    }

    // If token is already revoked, revoke the entire family (possible token theft)
    if (existingToken.isRevoked) {
      await revokeTokenFamily(
        existingToken.family,
        ipAddress,
        "Attempted reuse of revoked token",
      );
      return null;
    }

    // Revoke the current token
    await db
      .update(refreshTokens)
      .set({
        isRevoked: true,
        revokedAt: new Date(),
        revokedByIp: ipAddress || null,
      })
      .where(eq(refreshTokens.token, oldToken));

    // Issue a new token in the same family
    return generateRefreshToken(userId, ipAddress, {
      family: existingToken.family,
      expiresIn: options.expiresIn,
      rememberMe: options.rememberMe,
    });
  } catch (error) {
    logger.error("Refresh token rotation error:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

/**
 * Revoke a refresh token
 */
export async function revokeRefreshToken(
  token: string,
  ipAddress?: string,
  reason?: string,
): Promise<boolean> {
  try {
    const result = await db
      .update(refreshTokens)
      .set({
        isRevoked: true,
        revokedAt: new Date(),
        revokedByIp: ipAddress || null,
      })
      .where(eq(refreshTokens.token, token))
      .returning();

    return result.length > 0;
  } catch (error) {
    logger.error("Refresh token revocation error:", {
      error: error instanceof Error ? error.message : "Unknown error",
      reason,
    });
    return false;
  }
}

/**
 * Revoke all refresh tokens for a user
 */
export async function revokeAllUserRefreshTokens(
  userId: string,
  ipAddress?: string,
  reason?: string,
): Promise<boolean> {
  try {
    await db
      .update(refreshTokens)
      .set({
        isRevoked: true,
        revokedAt: new Date(),
        revokedByIp: ipAddress || null,
      })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          eq(refreshTokens.isRevoked, false),
        ),
      );

    return true;
  } catch (error) {
    logger.error("User refresh tokens revocation error:", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      reason,
    });
    return false;
  }
}

/**
 * Revoke all tokens in a family
 */
export async function revokeTokenFamily(
  family: string,
  ipAddress?: string,
  reason?: string,
): Promise<boolean> {
  try {
    await db
      .update(refreshTokens)
      .set({
        isRevoked: true,
        revokedAt: new Date(),
        revokedByIp: ipAddress || null,
      })
      .where(
        and(
          eq(refreshTokens.family, family),
          eq(refreshTokens.isRevoked, false),
        ),
      );

    return true;
  } catch (error) {
    logger.error("Token family revocation error:", {
      error: error instanceof Error ? error.message : "Unknown error",
      family,
      reason,
    });
    return false;
  }
}

/**
 * Blacklist a JWT token
 */
export async function blacklistToken(token: string): Promise<boolean> {
  try {
    const payload = await verifyToken(token);
    if (!payload || !payload.jti || !payload.exp) {
      return false;
    }

    await db.insert(tokenBlacklist).values({
      jti: payload.jti,
      expiresAt: new Date(payload.exp * 1000),
    });

    return true;
  } catch (error) {
    logger.error("Token blacklisting error:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return false;
  }
}

/**
 * Extract JTI from a token without verification
 * This is a helper function for blacklist checks
 */
function extractJtiFromToken(token: string): string | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return null;
    }

    const base64Payload = parts[1];
    if (!base64Payload) {
      return null;
    }

    const decodedPayload = Buffer.from(base64Payload, "base64").toString(
      "utf-8",
    );
    const payload = JSON.parse(decodedPayload);

    return payload?.jti || null;
  } catch {
    return null;
  }
}

/**
 * Check if a token is blacklisted
 */
export async function isTokenBlacklisted(token: string): Promise<boolean> {
  try {
    const jti = extractJtiFromToken(token);

    // If no jti claim, the token can't be blacklisted
    if (!jti) {
      return false;
    }

    // Check if the token is in the blacklist
    const blacklistedToken = await db.query.tokenBlacklist.findFirst({
      where: eq(tokenBlacklist.jti, jti),
    });

    return !!blacklistedToken;
  } catch (error) {
    logger.error("Token blacklist check error:", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return false;
  }
}

/**
 * Parse duration string into seconds
 */
function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);

  if (!match) {
    return 24 * 60 * 60; // Default to 1 day
  }

  const value = parseInt(match[1] || "1");
  const unit = match[2] || "d";

  switch (unit) {
    case "s":
      return value;
    case "m":
      return value * 60;
    case "h":
      return value * 60 * 60;
    case "d":
      return value * 24 * 60 * 60;
    default:
      return 24 * 60 * 60; // Default to 1 day
  }
}

/**
 * Extract JWT token from request headers
 */
export function extractToken(c: Context): string | null {
  // Get authorization header, checking both capitalized and lowercase versions
  const authHeader =
    c.req.header("Authorization") || c.req.header("authorization") || "";

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  return authHeader.substring(7);
}

/**
 * Get user ID from JWT token in request
 */
export async function getUserIdFromToken(c: Context): Promise<string | null> {
  const token = extractToken(c);
  if (!token) {
    return null;
  }

  const payload = await verifyToken(token);
  return payload?.sub || null;
}

/**
 * Get user email from JWT token in request
 */
export async function getUserEmailFromToken(
  c: Context,
): Promise<string | null> {
  const token = extractToken(c);
  if (!token) {
    return null;
  }

  const payload = await verifyToken(token);
  return payload?.email || null;
}

/**
 * Get tenant ID from JWT token in request
 */
export async function getTenantIdFromToken(c: Context): Promise<string | null> {
  const token = extractToken(c);
  if (!token) {
    return null;
  }

  const payload = await verifyToken(token);
  if (!payload || !payload["currentTenantId"]) {
    return null;
  }

  return payload["currentTenantId"] as string;
}

/**
 * Get roles from JWT token in request
 */
export async function getRolesFromToken(c: Context): Promise<string[]> {
  const token = extractToken(c);
  if (!token) {
    return [];
  }

  const payload = await verifyToken(token);
  return payload?.roles || [];
}

/**
 * Clean up expired tokens from blacklist
 * This should be run periodically as a maintenance task
 */
export async function cleanupExpiredBlacklistedTokens(): Promise<number> {
  try {
    const result = await db
      .delete(tokenBlacklist)
      .where(lt(tokenBlacklist.expiresAt, new Date()))
      .returning();

    return result.length;
  } catch (error) {
    logger.error("Error cleaning up expired blacklisted tokens", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return 0;
  }
}
