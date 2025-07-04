import * as webauthnService from "../services/webauthn.service";
import type { Context } from "hono";
import {
  registerCredentialSchema,
  verifyRegistrationSchema,
  authenticateSchema,
  credentialIdSchema,
  updateCredentialNameSchema,
} from "../schemas/webauthn.schema";
import {
  successResponse,
  handleControllerError,
  errorResponse,
  notFoundResponse,
} from "../utils/responseUtils";
import { validateRequestAndThrow } from "../utils/validator";

// Controller functions
export async function getRegistrationOptions(c: Context) {
  try {
    const user = c.get("user");
    const { credentialName } = await validateRequestAndThrow(
      c,
      registerCredentialSchema,
    );

    const options = await webauthnService.generateRegistrationOptions(
      user.id,
      user.email,
      user.email, // Use email as display name since AuthUser doesn't have a name property
    );

    return successResponse(c, { options });
  } catch (error) {
    return handleControllerError(c, error, "registration options");
  }
}

export async function verifyRegistration(c: Context) {
  try {
    const user = c.get("user");
    const { registrationResponse, credentialName } =
      await validateRequestAndThrow(c, verifyRegistrationSchema);

    const verification = await webauthnService.verifyRegistration(
      user.id,
      credentialName,
      registrationResponse,
    );

    return successResponse(c, {
      message: "Registration successful",
      credential: verification,
    });
  } catch (error) {
    return handleControllerError(c, error, "registration verification");
  }
}

export async function getAuthenticationOptions(c: Context) {
  try {
    const user = c.get("user");

    const options = await webauthnService.generateAuthenticationOptions(
      user.id,
    );

    return successResponse(c, { options });
  } catch (error) {
    return handleControllerError(c, error, "authentication options");
  }
}

export async function verifyAuthentication(c: Context) {
  try {
    const { authenticationResponse } = await validateRequestAndThrow(
      c,
      authenticateSchema,
    );

    const result = await webauthnService.verifyAuthentication(
      authenticationResponse,
    );

    if (!result || !result.userId) {
      return errorResponse(c, "Authentication failed", 401);
    }

    return successResponse(c, {
      message: "Authentication successful",
      userId: result.userId,
    });
  } catch (error) {
    return handleControllerError(c, error, "authentication verification");
  }
}

export async function getUserCredentials(c: Context) {
  try {
    const user = c.get("user");

    const credentials = await webauthnService.getUserCredentials(user.id);

    return successResponse(c, { credentials });
  } catch (error) {
    return handleControllerError(c, error, "user credentials");
  }
}

export async function deleteCredential(c: Context) {
  try {
    const user = c.get("user");
    const { credentialId } = await validateRequestAndThrow(
      c,
      credentialIdSchema,
    );

    const success = await webauthnService.deleteCredential(
      credentialId,
      user.id,
    );

    if (!success) {
      return notFoundResponse(c, "Credential not found");
    }

    return successResponse(c, { message: "Credential deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "delete credential");
  }
}

export async function updateCredentialName(c: Context) {
  try {
    const user = c.get("user");
    const { credentialId, name } = await validateRequestAndThrow(
      c,
      updateCredentialNameSchema,
    );

    const success = await webauthnService.renameCredential(
      credentialId,
      user.id,
      name,
    );

    if (!success) {
      return notFoundResponse(c, "Credential not found");
    }

    return successResponse(c, {
      message: "Credential name updated successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "update credential name");
  }
}
