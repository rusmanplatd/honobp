import type { Context } from "hono";
import { UserService } from "../services/user.service";
import * as ssoService from "../services/sso.service";
import {
  generateToken,
  generateRefreshToken,
  verifyRefreshToken,
  revokeRefreshToken,
  blacklistToken,
} from "../utils/jwt";
import * as mfaService from "../services/mfa.service";
import { MFAMethod } from "../services/mfa.service";
import * as webauthnService from "../services/webauthn.service";
import * as jose from "jose";
import { env } from "../config/env";
import { getClientIp } from "../utils/requestUtils";
import * as passwordService from "../services/password.service";
import * as emailVerificationService from "../services/email-verification.service";
import { nanoid } from "nanoid";
import { sessionManager } from "../utils/auth";
import { validateRequestAndThrow } from "../utils/validator";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  handleControllerError,
  badRequestResponse,
  notFoundResponse,
} from "../utils/responseUtils";
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  mfaVerificationSchema,
} from "../schemas/auth.schema";

const userService = new UserService();

/**
 * Register a new user
 */
export async function register(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, registerSchema);
    const { name, email, password } = data;

    // Get tenant ID from context
    const tenantId = c.get("tenantId");

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Check if user already exists
    const existingUser = await userService.getUserByEmail(email, tenantId);
    if (existingUser) {
      return errorResponse(c, "User already exists", 400);
    }

    // Validate password against policy
    const validation = await passwordService.validatePassword(password);
    if (!validation.valid) {
      return errorResponse(
        c,
        "Password doesn't meet requirements",
        400,
        validation.errors,
      );
    }

    // Create user
    const user = await userService.createUser({
      name,
      email,
      password,
      tenantId,
      emailVerified: env.REQUIRE_EMAIL_VERIFICATION,
      passwordChangedAt: new Date(),
    });

    if (!user) {
      return errorResponse(c, "Failed to create user", 500);
    }

    // Send verification email if required
    if (env.REQUIRE_EMAIL_VERIFICATION) {
      const verificationUrl = `${new URL(c.req.url).origin}/verify-email`;
      await emailVerificationService.resendVerificationEmail(
        user.id,
        verificationUrl,
      );
    }

    // Generate JWT token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
    });

    // Generate refresh token
    const clientIp = getClientIp(c);
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);

    return successResponse(c, {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token,
      refreshToken: refreshTokenResult.token,
      requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
    });
  } catch (error) {
    return handleControllerError(c, error, "user registration");
  }
}

/**
 * Login with email and password
 */
export async function login(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, loginSchema);
    const { email, password, rememberDevice } = data;

    // Get tenant ID from context
    const tenantId = c.get("tenantId");

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Get client IP and user agent for security checks
    const clientIp = getClientIp(c);
    const userAgent = c.req.header("User-Agent") || "unknown";

    // Check if account is locked due to too many failed attempts
    const user = await userService.getUserByEmail(email, tenantId);

    if (!user) {
      // Record failed attempt for non-existent user (to prevent timing attacks)
      await passwordService.recordFailedLoginAttempt(email, clientIp);

      return errorResponse(c, "Invalid credentials", 401);
    }

    // Check if account is locked
    const isLocked = await passwordService.isAccountLocked(user.id);
    if (isLocked) {
      return errorResponse(
        c,
        "Account is temporarily locked due to too many failed login attempts. Please try again later.",
        401,
      );
    }

    // Verify credentials
    const isValidCredentials = await userService.verifyCredentials(
      email,
      password,
      tenantId,
    );

    if (!isValidCredentials) {
      // Record failed attempt
      const result = await passwordService.recordFailedLoginAttempt(
        email,
        clientIp,
      );

      const message = result.locked
        ? "Account is temporarily locked due to too many failed login attempts. Please try again later."
        : "Invalid credentials";

      return errorResponse(
        c,
        message,
        401,
        result.locked
          ? undefined
          : { attemptsLeft: result.attemptsLeft.toString() },
      );
    }

    // Reset failed login attempts
    await passwordService.resetFailedLoginAttempts(user.id);

    // Check if email verification is required
    const isEmailVerified = await emailVerificationService.isEmailVerified(
      user.id,
    );
    if (!isEmailVerified && env.REQUIRE_EMAIL_VERIFICATION) {
      // Send verification email if not already sent
      const verificationUrl = `${new URL(c.req.url).origin}/verify-email`;
      await emailVerificationService.resendVerificationEmail(
        user.id,
        verificationUrl,
      );

      return errorResponse(
        c,
        "Please verify your email before logging in",
        401,
        { requireEmailVerification: "true" },
      );
    }

    // Check if MFA is required
    const mfaRequired = await mfaService.isMFARequired(
      user.id,
      clientIp,
      userAgent,
    );

    if (mfaRequired.required) {
      // Check if device is remembered
      const deviceId = c.req.header("X-Device-ID") || "";
      const isDeviceRemembered = await mfaService.isDeviceRemembered(
        user.id,
        deviceId,
      );

      if (!isDeviceRemembered) {
        // Generate MFA session token
        const mfaToken = await generateMFASessionToken(user, rememberDevice);

        // Get available MFA methods
        const availableMethods = await mfaService.getAvailableMFAMethods(
          user.id,
        );

        return successResponse(c, {
          requireMFA: true,
          mfaToken,
          availableMethods,
          riskLevel: mfaRequired.riskBased ? "high" : "normal",
        });
      }
    }

    // Generate JWT token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
    });

    // Generate refresh token
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);

    // Remember device if requested
    if (rememberDevice) {
      const deviceId = c.req.header("X-Device-ID");
      if (deviceId) {
        await mfaService.rememberDevice(user.id, deviceId, clientIp, userAgent);
      }
    }

    return successResponse(c, {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token,
      refreshToken: refreshTokenResult.token,
    });
  } catch (error) {
    return handleControllerError(c, error, "user login");
  }
}

/**
 * Refresh access token using refresh token
 */
export async function refreshToken(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, refreshTokenSchema);
    const { refreshToken: token } = data;

    // Verify refresh token
    const decoded = await verifyRefreshToken(token);
    if (!decoded) {
      return unauthorizedResponse(c, "Invalid refresh token");
    }

    // Get user
    const user = await userService.getUserById(decoded.userId);
    if (!user) {
      return unauthorizedResponse(c, "User not found");
    }

    // Generate new access token
    const tenantId = c.get("tenantId");
    const newToken = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
    });

    return successResponse(c, {
      token: newToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "token refresh");
  }
}

/**
 * Logout user and revoke refresh token
 */
export async function logout(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, refreshTokenSchema);
    const { refreshToken: token } = data;

    // Get authorization header for access token
    const authHeader = c.req.header("Authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const accessToken = authHeader.substring(7);
      // Blacklist the access token
      await blacklistToken(accessToken);
    }

    // Revoke refresh token
    if (token) {
      await revokeRefreshToken(token);
    }

    return successResponse(c, { message: "Logged out successfully" });
  } catch (error) {
    return handleControllerError(c, error, "user logout");
  }
}

/**
 * Verify MFA token and complete login
 */
export async function verifyMFA(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, mfaVerificationSchema);
    const { type, code, sessionToken } = data;

    // Verify MFA session token
    const mfaSession = await verifyMFASessionToken(sessionToken);
    if (!mfaSession) {
      return unauthorizedResponse(c, "Invalid MFA token");
    }

    const user = mfaSession.user;

    // Verify MFA code based on method
    let verificationResult: {
      success: boolean;
      message: string;
      remainingCodes?: number;
    } = { success: false, message: "Invalid method" };

    switch (type) {
      case MFAMethod.TOTP:
        verificationResult = await mfaService.verifyTOTP(user.id, code);
        break;
      case MFAMethod.SMS:
        verificationResult = await mfaService.verifySMS(user.id, code);
        break;
      case MFAMethod.EMAIL:
        verificationResult = await mfaService.verifyEmail(user.id, code);
        break;
      case MFAMethod.BACKUP:
        verificationResult = await mfaService.verifyBackupCode(user.id, code);
        break;
      default:
        return badRequestResponse(c, "Invalid MFA method");
    }

    if (!verificationResult.success) {
      return errorResponse(c, verificationResult.message, 401);
    }

    // Generate JWT token
    const tenantId = c.get("tenantId");
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
    });

    // Generate refresh token
    const clientIp = getClientIp(c);
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);

    // Remember device if requested
    if (mfaSession.rememberDevice) {
      const deviceId = c.req.header("X-Device-ID");
      if (deviceId) {
        const userAgent = c.req.header("User-Agent") || "unknown";
        await mfaService.rememberDevice(user.id, deviceId, clientIp, userAgent);
      }
    }

    return successResponse(c, {
      user: {
        id: user.id,
        name: user.name || "User",
        email: user.email,
      },
      token,
      refreshToken: refreshTokenResult.token,
    });
  } catch (error) {
    return handleControllerError(c, error, "MFA verification");
  }
}

// OAuth login
export async function oauthLogin(c: Context) {
  try {
    const provider = c.req.param("provider");

    // Validate provider
    if (!["google", "github", "microsoft", "facebook"].includes(provider)) {
      return errorResponse(c, `Unsupported OAuth provider: ${provider}`, 400);
    }

    // Get tenant ID from context
    const tenantId = c.get("tenantId");

    // Generate state parameter to prevent CSRF
    const state = nanoid();

    // Store state in session or cookie
    c.cookie("oauth_state", state, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "Lax",
      maxAge: 60 * 10, // 10 minutes
    });

    // Get provider config
    const providerConfig = await ssoService.getProviderConfig(provider);

    if (!providerConfig) {
      return errorResponse(
        c,
        `OAuth provider ${provider} is not configured`,
        404,
      );
    }

    // Generate redirect URL
    const redirectUrl = `${env.APP_URL}/auth/callback/${provider}`;

    // Get authorization URL
    const authUrl = await ssoService.generateAuthorizationUrl(
      tenantId,
      providerConfig.id,
      redirectUrl,
    );

    if (!authUrl) {
      return errorResponse(c, "Failed to generate authorization URL", 500);
    }

    return successResponse(c, {
      redirectUrl: authUrl,
    });
  } catch (error) {
    return handleControllerError(c, error, "OAuth login");
  }
}

// OAuth callback
export async function oauthCallback(c: Context) {
  try {
    const code = c.req.query("code");
    const state = c.req.query("state");

    if (!code || !state) {
      return badRequestResponse(c, "Missing code or state parameter");
    }

    // Verify state to prevent CSRF
    const isValidState = await ssoService.verifyOAuthState(state);
    if (!isValidState) {
      return unauthorizedResponse(c, "Invalid state parameter");
    }

    // Exchange code for tokens and user info
    const result = await ssoService.handleOAuthCallback(code, state);

    if (!result.user) {
      return errorResponse(c, "OAuth authentication failed", 400);
    }

    const { user: oauthUser } = result;
    if (!oauthUser) {
      return errorResponse(c, "Failed to get user information", 400);
    }

    // Get tenant ID from context
    const tenantId = c.get("tenantId");

    // Check if user exists
    let user = await userService.getUserByEmail(oauthUser.email, tenantId);

    if (!user) {
      // Create new user
      user = await userService.createUser({
        name: oauthUser.name,
        email: oauthUser.email,
        tenantId,
        emailVerified: true, // OAuth users are considered verified
      });

      if (!user) {
        return errorResponse(c, "Failed to create user", 500);
      }
    }

    // Generate JWT token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
    });

    // Generate refresh token
    const clientIp = getClientIp(c);
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);

    return successResponse(c, {
      user: {
        id: user.id,
        name: user.name || "User",
        email: user.email,
      },
      token,
      refreshToken: refreshTokenResult.token,
    });
  } catch (error) {
    return handleControllerError(c, error, "OAuth callback");
  }
}

// Get WebAuthn authentication options for passwordless login
export async function getWebAuthnLoginOptions(c: Context) {
  try {
    // Get tenant ID from context
    const tenantId = c.get("tenantId");

    // Get email from request if provided (optional)
    const body = await c.req.json().catch(() => ({}));
    const email = body.email || undefined;

    // Generate authentication options
    const options = await webauthnService.generateLoginOptions(email, tenantId);

    return successResponse(c, { options });
  } catch (error) {
    return handleControllerError(c, error, "WebAuthn login options");
  }
}

// Verify WebAuthn authentication for passwordless login
export async function verifyWebAuthnLogin(c: Context) {
  try {
    // Get tenant ID from context
    const tenantId = c.get("tenantId");

    // Get authentication response from request
    const { authenticationResponse } = await c.req.json();

    if (!authenticationResponse) {
      return badRequestResponse(c, "Authentication response is required");
    }

    // Verify authentication
    const verification = await webauthnService.verifyAuthentication(
      authenticationResponse,
    );

    if (!verification || !verification.userId) {
      return unauthorizedResponse(c, "Authentication failed");
    }

    // Get user
    const user = await userService.getUserById(verification.userId);

    if (!user) {
      return notFoundResponse(c, "User not found");
    }

    // Get client IP for logging
    const clientIp = getClientIp(c);

    // Generate token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
    });

    // Generate refresh token
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);

    return successResponse(c, {
      accessToken: token,
      refreshToken: refreshTokenResult.token,
      user: {
        id: user.id,
        name: user.name || "User",
        email: user.email,
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "WebAuthn login verification");
  }
}

// Helper functions
async function generateMFASessionToken(
  user: { id: string; email: string; [key: string]: any },
  rememberMe: boolean = false,
) {
  const payload = {
    userId: user.id,
    email: user.email,
    tenantId: user.tenantId,
    rememberMe,
    exp: Math.floor(Date.now() / 1000) + 60 * 10, // 10 minutes
  };

  const secret = new TextEncoder().encode(env.JWT_SECRET);
  return await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secret);
}

async function verifyMFASessionToken(token: string) {
  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jose.jwtVerify(token, secret);
    const mfaPayload = payload as {
      userId: string;
      email: string;
      name: string;
      tenantId: string;
      rememberMe?: boolean;
    };

    return {
      user: {
        id: mfaPayload.userId,
        email: mfaPayload.email,
        name: mfaPayload.name,
        tenantId: mfaPayload.tenantId,
      },
      rememberDevice: mfaPayload.rememberMe || false,
    };
  } catch {
    return null;
  }
}

/**
 * Get user session analytics
 */
export async function getUserSessionAnalytics(c: Context) {
  try {
    const userId = c.get("userId");
    if (!userId) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    const analytics = await sessionManager.getUserSessionAnalytics(userId);

    return successResponse(c, analytics);
  } catch (error) {
    return handleControllerError(c, error, "user session analytics");
  }
}

/**
 * Get global session analytics (admin only)
 */
export async function getGlobalSessionAnalytics(c: Context) {
  try {
    const analytics = await sessionManager.getGlobalSessionAnalytics();

    return successResponse(c, analytics);
  } catch (error) {
    return handleControllerError(c, error, "global session analytics");
  }
}

/**
 * Get user's active sessions
 */
export async function getUserActiveSessions(c: Context) {
  try {
    const userId = c.get("userId");
    if (!userId) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    const sessions = await sessionManager.getUserActiveSessions(userId);

    return successResponse(c, { sessions });
  } catch (error) {
    return handleControllerError(c, error, "user active sessions");
  }
}

/**
 * Terminate a specific session
 */
export async function terminateSession(c: Context) {
  try {
    const userId = c.get("userId");
    const sessionId = c.req.param("sessionId");

    if (!userId) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    if (!sessionId) {
      return badRequestResponse(c, "Session ID is required");
    }

    // Verify the session belongs to the user
    const session = await sessionManager.getSession(sessionId);
    if (!session || session.userId !== userId) {
      return notFoundResponse(c, "Session not found");
    }

    const success = await sessionManager.terminateSession(
      sessionId,
      "user_terminated",
    );

    return successResponse(c, {
      message: success
        ? "Session terminated successfully"
        : "Failed to terminate session",
    });
  } catch (error) {
    return handleControllerError(c, error, "session termination");
  }
}

/**
 * Terminate all sessions except current
 */
export async function terminateAllOtherSessions(c: Context) {
  try {
    const userId = c.get("userId");
    const currentSessionId = c.get("sessionId"); // From JWT payload

    if (!userId) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    const terminatedCount = await sessionManager.terminateAllUserSessions(
      userId,
      currentSessionId,
    );

    return successResponse(c, {
      message: `${terminatedCount} sessions terminated successfully`,
      terminatedCount,
    });
  } catch (error) {
    return handleControllerError(c, error, "session termination");
  }
}

/**
 * Detect suspicious activity for current session
 */
export async function detectSuspiciousActivity(c: Context) {
  try {
    const sessionId = c.get("sessionId");

    if (!sessionId) {
      return unauthorizedResponse(c, "No active session");
    }

    const alerts = await sessionManager.detectSuspiciousActivity(sessionId);

    return successResponse(c, { alerts });
  } catch (error) {
    return handleControllerError(c, error, "suspicious activity detection");
  }
}

/**
 * Refresh session with new tokens
 */
export async function refreshSession(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, refreshTokenSchema);
    const { refreshToken: token } = data;

    // Verify refresh token
    const decoded = await verifyRefreshToken(token);
    if (!decoded) {
      return unauthorizedResponse(c, "Invalid refresh token");
    }

    // Get user
    const user = await userService.getUserById(decoded.userId);
    if (!user) {
      return notFoundResponse(c, "User not found");
    }

    // Get client IP and user agent for security checks
    const clientIp = getClientIp(c);
    const userAgent = c.req.header("User-Agent") || "unknown";

    // Create device info for session refresh
    const deviceInfo = {
      fingerprint: c.req.header("X-Device-Fingerprint") || "unknown",
      userAgent,
      ipAddress: clientIp,
      platform: c.req.header("X-Platform"),
      browser: c.req.header("X-Browser"),
      version: c.req.header("X-Version"),
      isMobile: c.req.header("X-Is-Mobile") === "true",
      location: {
        country: c.req.header("X-Country"),
        region: c.req.header("X-Region"),
        city: c.req.header("X-City"),
      },
    };

    // Refresh session
    const sessionResult = await sessionManager.refreshSession(
      decoded.userId,
      token,
      deviceInfo,
    );

    if (!sessionResult.success) {
      return errorResponse(
        c,
        sessionResult.message || "Failed to refresh session",
        401,
      );
    }

    return successResponse(c, {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token: sessionResult.token,
      refreshToken: sessionResult.refreshToken,
    });
  } catch (error) {
    return handleControllerError(c, error, "session refresh");
  }
}
