import * as mfaService from "../services/mfa.service";
import type { Context } from "hono";
import {
  initTOTPSchema,
  verifyTOTPSchema,
  verifyBackupCodeSchema,
  initSMSSchema,
  verifySMSSchema,
  sendSMSCodeSchema,
} from "../schemas/mfa.schema";
import { validateRequestAndThrow } from "../utils/validator";
import {
  successResponse,
  errorResponse,
  badRequestResponse,
  notFoundResponse,
  handleControllerError,
} from "../utils/responseUtils";

// Response schemas are now imported from ../schemas/mfa.schema.ts

/**
 * Get MFA status and available methods for the current user
 */
export async function getMFAStatus(c: Context) {
  try {
    const user = c.get("user");

    const enabled = await mfaService.isMFAEnabled(user.id);
    const settings = await mfaService.getMFASettings(user.id);
    const methods = await mfaService.getAvailableMethods(user.id);

    return successResponse(c, {
      enabled,
      preferredMethod: settings?.preferredMethod || null,
      methods,
    });
  } catch (error) {
    return handleControllerError(c, error, "MFA status");
  }
}

/**
 * Initialize TOTP setup for the current user
 */
export async function initializeTOTP(c: Context) {
  try {
    const user = c.get("user");
    const { deviceName } = await validateRequestAndThrow(c, initTOTPSchema);

    // Initialize TOTP setup
    const device = await mfaService.initializeTOTP(user.id, deviceName);

    if (!device) {
      return errorResponse(c, "Failed to initialize TOTP device", 500);
    }

    // Generate QR code
    const email = user.email || `user-${user.id}@example.com`;
    const qrCodeResult = await mfaService.generateTOTPQRCode(
      user.id,
      device.id,
      email,
    );

    if (!qrCodeResult.success) {
      return errorResponse(
        c,
        qrCodeResult.message || "Failed to generate QR code",
        500,
      );
    }

    return successResponse(c, {
      deviceId: device.id,
      qrCode: qrCodeResult.qrCode || "",
      secret: qrCodeResult.secret || "",
    });
  } catch (error) {
    return handleControllerError(c, error, "TOTP initialization");
  }
}

/**
 * Verify TOTP token and complete setup
 */
export async function verifyTOTP(c: Context) {
  try {
    const user = c.get("user");
    const { deviceId, token } = await validateRequestAndThrow(
      c,
      verifyTOTPSchema,
    );

    const result = await mfaService.verifyAndCompleteTOTPSetup(
      user.id,
      deviceId,
      token,
    );

    if (!result.success) {
      return badRequestResponse(c, result.message || "Invalid token");
    }

    return successResponse(c, {
      message: "TOTP verified successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "TOTP verification");
  }
}

/**
 * Initialize SMS-based MFA for the current user
 */
export async function initializeSMS(c: Context) {
  try {
    const user = c.get("user");
    const { phoneNumber } = await validateRequestAndThrow(c, initSMSSchema);

    const result = await mfaService.initializeSMS(user.id, phoneNumber);

    if (!result.success) {
      return badRequestResponse(
        c,
        result.message || "Failed to initialize SMS",
      );
    }

    return successResponse(c, {
      deviceId: result.deviceId,
      message: result.message || "SMS verification code sent",
    });
  } catch (error) {
    return handleControllerError(c, error, "SMS initialization");
  }
}

/**
 * Verify SMS code and complete setup
 */
export async function verifySMS(c: Context) {
  try {
    const user = c.get("user");
    const { deviceId, code } = await validateRequestAndThrow(
      c,
      verifySMSSchema,
    );

    const result = await mfaService.verifyAndCompleteSMSSetup(
      user.id,
      deviceId,
      code,
    );

    if (!result.success) {
      return badRequestResponse(c, result.message || "Invalid code");
    }

    return successResponse(c, {
      message: "SMS verified successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "SMS verification");
  }
}

/**
 * Send a new SMS verification code
 */
export async function sendSMSCode(c: Context) {
  try {
    const user = c.get("user");
    const { deviceId } = await validateRequestAndThrow(c, sendSMSCodeSchema);

    const result = await mfaService.sendSMSVerificationCode(user.id, deviceId);

    if (!result.success) {
      return badRequestResponse(c, result.message || "Failed to send SMS code");
    }

    return successResponse(c, {
      message: "SMS code sent",
    });
  } catch (error) {
    return handleControllerError(c, error, "SMS code sending");
  }
}

/**
 * Generate new backup codes for MFA
 */
export async function generateBackupCodes(c: Context) {
  try {
    const user = c.get("user");

    const result = await mfaService.regenerateBackupCodes(user.id);

    if (!result.success) {
      return errorResponse(
        c,
        result.message || "Failed to generate backup codes",
        500,
      );
    }

    return successResponse(c, {
      backupCodes: result.backupCodes,
      message: "Backup codes generated successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "backup codes generation");
  }
}

/**
 * Get existing backup codes for the current user
 */
export async function getBackupCodes(c: Context) {
  try {
    const user = c.get("user");

    const settings = await mfaService.getMFASettings(user.id);

    if (!settings || !settings.backupCodes) {
      return notFoundResponse(c, "No backup codes found");
    }

    return successResponse(c, {
      backupCodes: settings.backupCodes,
    });
  } catch (error) {
    return handleControllerError(c, error, "backup codes retrieval");
  }
}

/**
 * Verify a backup code for MFA
 */
export async function verifyBackupCode(c: Context) {
  try {
    const user = c.get("user");
    const { code } = await validateRequestAndThrow(c, verifyBackupCodeSchema);

    const result = await mfaService.verifyBackupCode(user.id, code);

    if (!result.success) {
      return badRequestResponse(c, result.message || "Invalid backup code");
    }

    return successResponse(c, {
      message: "Backup code verified successfully",
      remainingCodes: result.remainingCodes,
    });
  } catch (error) {
    return handleControllerError(c, error, "backup code verification");
  }
}

/**
 * Disable MFA for the current user
 */
export async function disableMFA(c: Context) {
  try {
    const user = c.get("user");

    const result = await mfaService.disableMFA(user.id);

    if (!result.success) {
      return errorResponse(c, result.message || "Failed to disable MFA", 500);
    }

    return successResponse(c, {
      message: "MFA disabled successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "MFA disabling");
  }
}
