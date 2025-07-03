import * as webauthnService from '../services/webauthn.service';
import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';
import {
  registerCredentialSchema,
  verifyRegistrationSchema,
  authenticateSchema,
  credentialIdSchema,
  updateCredentialNameSchema,
  registrationOptionsResponseSchema,
  verifyRegistrationResponseSchema,
  authenticationOptionsResponseSchema,
  verifyAuthenticationResponseSchema,
  credentialsResponseSchema,
  successResponseSchema
} from '../schemas/webauthn.schema';

// Controller functions
export async function getRegistrationOptions(c: Context) {
  try {
    const user = c.get('user');
    const { credentialName } = await c.req.json();
    
    const options = await webauthnService.generateRegistrationOptions(
      user.id, 
      user.email, 
      user.email // Use email as display name since AuthUser doesn't have a name property
    );
    
    return c.json({
      success: true,
      options,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, {
      message: 'Failed to generate registration options',
    });
  }
}

export async function verifyRegistration(c: Context) {
  try {
    const user = c.get('user');
    const { registrationResponse, credentialName } = await c.req.json();
    
    const verification = await webauthnService.verifyRegistration(
      user.id,
      credentialName,
      registrationResponse
    );
    
    return c.json({
      success: true,
      message: 'Registration successful',
      credential: verification,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    return c.json({
      success: false,
      message: error instanceof Error ? error.message : 'Registration failed',
    }, 400);
  }
}

export async function getAuthenticationOptions(c: Context) {
  try {
    const user = c.get('user');
    
    const options = await webauthnService.generateAuthenticationOptions(user.id);
    
    return c.json({
      success: true,
      options,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, {
      message: 'Failed to generate authentication options',
    });
  }
}

export async function verifyAuthentication(c: Context) {
  try {
    const { authenticationResponse } = await c.req.json();
    
    const result = await webauthnService.verifyAuthentication(authenticationResponse);
    
    if (!result || !result.userId) {
      return c.json({
        success: false,
        message: 'Authentication failed',
      }, 401);
    }
    
    return c.json({
      success: true,
      message: 'Authentication successful',
      userId: result.userId,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    return c.json({
      success: false,
      message: error instanceof Error ? error.message : 'Authentication failed',
    }, 401);
  }
}

export async function getUserCredentials(c: Context) {
  try {
    const user = c.get('user');
    
    const credentials = await webauthnService.getUserCredentials(user.id);
    
    return c.json({
      success: true,
      credentials,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, {
      message: 'Failed to retrieve credentials',
    });
  }
}

export async function deleteCredential(c: Context) {
  try {
    const user = c.get('user');
    const credentialId = c.req.param('credentialId');
    
    const deleted = await webauthnService.deleteCredential(credentialId, user.id);
    
    if (!deleted) {
      return c.json({
        success: false,
        message: 'Credential not found or you do not have permission to delete it',
      }, 404);
    }
    
    return c.json({
      success: true,
      message: 'Credential deleted successfully',
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, {
      message: 'Failed to delete credential',
    });
  }
}

export async function updateCredentialName(c: Context) {
  try {
    const user = c.get('user');
    const { name } = await c.req.json();
    const credentialId = c.req.param('credentialId');
    
    const updated = await webauthnService.renameCredential(credentialId, user.id, name);
    
    if (!updated) {
      return c.json({
        success: false,
        message: 'Credential not found or you do not have permission to update it',
      }, 404);
    }
    
    return c.json({
      success: true,
      message: 'Credential name updated successfully',
      credential: updated,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, {
      message: 'Failed to update credential name',
    });
  }
}
