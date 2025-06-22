import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { WebAuthnService } from '../services/webauthn.service';
import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';

const webauthnService = new WebAuthnService();

// Schemas
const registerCredentialSchema = z.object({
  credentialName: z.string().min(1),
});

const verifyRegistrationSchema = z.object({
  registrationResponse: z.any(), // Complex object from @simplewebauthn/browser
  credentialName: z.string().min(1),
});

const authenticateSchema = z.object({
  authenticationResponse: z.any(), // Complex object from @simplewebauthn/browser
});

const credentialIdSchema = z.object({
  credentialId: z.number(),
});

const updateCredentialNameSchema = z.object({
  credentialId: z.number(),
  name: z.string().min(1),
});

// Response schemas
const registrationOptionsResponseSchema = z.object({
  success: z.boolean(),
  options: z.any(),
  message: z.string().optional(),
});

const verifyRegistrationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  credential: z.any().optional(),
});

const authenticationOptionsResponseSchema = z.object({
  success: z.boolean(),
  options: z.any(),
  message: z.string().optional(),
});

const verifyAuthenticationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  userId: z.number().optional(),
});

const credentialsResponseSchema = z.object({
  success: z.boolean(),
  credentials: z.array(z.object({
    id: z.number(),
    name: z.string(),
    createdAt: z.string(),
  })),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const webauthnRoutes = new OpenAPIHono()
  // Registration options
  .openapi(
    createRoute({
      method: 'post',
      path: '/register/options',
      tags: ['WebAuthn'],
      summary: 'Get WebAuthn registration options',
      description: 'Get options for registering a new WebAuthn credential',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: registerCredentialSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Registration options',
          content: {
            'application/json': {
              schema: registrationOptionsResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { credentialName } = await c.req.json();
        
        const options = await webauthnService.generateRegistrationOptions(user.id, credentialName);
        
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
  )
  
  // Verify registration
  .openapi(
    createRoute({
      method: 'post',
      path: '/register/verify',
      tags: ['WebAuthn'],
      summary: 'Verify WebAuthn registration',
      description: 'Verify a WebAuthn registration response',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: verifyRegistrationSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Registration verified',
          content: {
            'application/json': {
              schema: verifyRegistrationResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid registration response',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { registrationResponse, credentialName } = await c.req.json();
        
        const verification = await webauthnService.verifyRegistration(
          user.id,
          registrationResponse,
          credentialName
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
  )
  
  // Authentication options
  .openapi(
    createRoute({
      method: 'post',
      path: '/authenticate/options',
      tags: ['WebAuthn'],
      summary: 'Get WebAuthn authentication options',
      description: 'Get options for authenticating with WebAuthn',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Authentication options',
          content: {
            'application/json': {
              schema: authenticationOptionsResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Verify authentication
  .openapi(
    createRoute({
      method: 'post',
      path: '/authenticate/verify',
      tags: ['WebAuthn'],
      summary: 'Verify WebAuthn authentication',
      description: 'Verify a WebAuthn authentication response',
      request: {
        body: {
          content: {
            'application/json': {
              schema: authenticateSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Authentication verified',
          content: {
            'application/json': {
              schema: verifyAuthenticationResponseSchema,
            },
          },
        },
        401: {
          description: 'Authentication failed',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const { authenticationResponse } = await c.req.json();
        
        const { verified, userId } = await webauthnService.verifyAuthentication(authenticationResponse);
        
        if (!verified) {
          return c.json({
            success: false,
            message: 'Authentication failed',
          }, 401);
        }
        
        return c.json({
          success: true,
          message: 'Authentication successful',
          userId,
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
  )
  
  // List credentials
  .openapi(
    createRoute({
      method: 'get',
      path: '/credentials',
      tags: ['WebAuthn'],
      summary: 'List WebAuthn credentials',
      description: 'List all WebAuthn credentials for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'List of credentials',
          content: {
            'application/json': {
              schema: credentialsResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Delete credential
  .openapi(
    createRoute({
      method: 'delete',
      path: '/credentials/:credentialId',
      tags: ['WebAuthn'],
      summary: 'Delete WebAuthn credential',
      description: 'Delete a WebAuthn credential',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Credential deleted',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Credential not found',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const credentialId = Number(c.req.param('credentialId'));
        
        const deleted = await webauthnService.deleteCredential(user.id, credentialId);
        
        if (!deleted) {
          return c.json({
            success: false,
            message: 'Credential not found or does not belong to this user',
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
  )
  
  // Update credential name
  .openapi(
    createRoute({
      method: 'put',
      path: '/credentials/:credentialId',
      tags: ['WebAuthn'],
      summary: 'Update WebAuthn credential name',
      description: 'Update the name of a WebAuthn credential',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: z.object({
                name: z.string().min(1),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Credential updated',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Credential not found',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const credentialId = Number(c.req.param('credentialId'));
        const { name } = await c.req.json();
        
        const updated = await webauthnService.updateCredentialName(user.id, credentialId, name);
        
        if (!updated) {
          return c.json({
            success: false,
            message: 'Credential not found or does not belong to this user',
          }, 404);
        }
        
        return c.json({
          success: true,
          message: 'Credential name updated successfully',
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
  );
