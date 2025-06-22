import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { WebAuthnService } from '../services/webauthn.service';
import { HTTPException } from 'hono/http-exception';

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
  // Get registration options
  .openapi(
    createRoute({
      method: 'post',
      path: '/register/options',
      tags: ['WebAuthn'],
      summary: 'Get registration options',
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
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = registerCredentialSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Generate registration options
        const options = await webauthnService.generateRegistrationOptions(
          user.id,
          user.email
        );
        
        return c.json({
          success: true,
          options,
        });
      } catch (error) {
        console.error('Error generating registration options:', error);
        throw new HTTPException(500, { message: 'Failed to generate registration options' });
      }
    }
  )
  
  // Verify registration
  .openapi(
    createRoute({
      method: 'post',
      path: '/register/verify',
      tags: ['WebAuthn'],
      summary: 'Verify registration',
      description: 'Verify WebAuthn registration response',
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
          description: 'Registration verification',
          content: {
            'application/json': {
              schema: verifyRegistrationResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = verifyRegistrationSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Verify registration
        const result = await webauthnService.verifyRegistration(
          user.id,
          validation.data.registrationResponse,
          validation.data.credentialName
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        console.error('Error verifying registration:', error);
        throw new HTTPException(500, { message: 'Failed to verify registration' });
      }
    }
  )
  
  // Get authentication options
  .openapi(
    createRoute({
      method: 'post',
      path: '/authenticate/options',
      tags: ['WebAuthn'],
      summary: 'Get authentication options',
      description: 'Get options for WebAuthn authentication',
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
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        
        // Generate authentication options
        const options = await webauthnService.generateAuthenticationOptions(user.id);
        
        return c.json({
          success: true,
          options,
        });
      } catch (error) {
        console.error('Error generating authentication options:', error);
        throw new HTTPException(500, { message: 'Failed to generate authentication options' });
      }
    }
  )
  
  // Verify authentication
  .openapi(
    createRoute({
      method: 'post',
      path: '/authenticate/verify',
      tags: ['WebAuthn'],
      summary: 'Verify authentication',
      description: 'Verify WebAuthn authentication response',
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
          description: 'Authentication verification',
          content: {
            'application/json': {
              schema: verifyAuthenticationResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
      },
    }),
    async (c) => {
      try {
        const body = await c.req.json();
        
        // Validate request
        const validation = authenticateSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Verify authentication
        const result = await webauthnService.verifyAuthentication(
          validation.data.authenticationResponse
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        console.error('Error verifying authentication:', error);
        throw new HTTPException(500, { message: 'Failed to verify authentication' });
      }
    }
  )
  
  // Get credentials
  .openapi(
    createRoute({
      method: 'get',
      path: '/credentials',
      tags: ['WebAuthn'],
      summary: 'Get credentials',
      description: 'Get all WebAuthn credentials for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User credentials',
          content: {
            'application/json': {
              schema: credentialsResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        
        // Get user credentials
        const credentials = await webauthnService.getUserCredentials(user.id);
        
        return c.json({
          success: true,
          credentials: credentials.map(cred => ({
            id: cred.id,
            name: cred.name,
            createdAt: cred.createdAt,
          })),
        });
      } catch (error) {
        console.error('Error getting credentials:', error);
        throw new HTTPException(500, { message: 'Failed to get credentials' });
      }
    }
  )
  
  // Delete credential
  .openapi(
    createRoute({
      method: 'delete',
      path: '/credentials/:credentialId',
      tags: ['WebAuthn'],
      summary: 'Delete credential',
      description: 'Delete a WebAuthn credential',
      security: [{ bearerAuth: [] }],
      request: {
        params: credentialIdSchema,
      },
      responses: {
        200: {
          description: 'Credential deleted',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const credentialId = parseInt(c.req.param('credentialId'));
        
        if (isNaN(credentialId)) {
          return c.json({
            success: false,
            message: 'Invalid credential ID',
          }, 400);
        }
        
        // Delete credential
        const result = await webauthnService.deleteCredential(credentialId, user.id);
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        console.error('Error deleting credential:', error);
        throw new HTTPException(500, { message: 'Failed to delete credential' });
      }
    }
  )
  
  // Update credential name
  .openapi(
    createRoute({
      method: 'put',
      path: '/credentials/:credentialId',
      tags: ['WebAuthn'],
      summary: 'Update credential name',
      description: 'Update the name of a WebAuthn credential',
      security: [{ bearerAuth: [] }],
      request: {
        params: credentialIdSchema,
        body: {
          content: {
            'application/json': {
              schema: updateCredentialNameSchema,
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
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const credentialId = parseInt(c.req.param('credentialId'));
        const body = await c.req.json();
        
        if (isNaN(credentialId)) {
          return c.json({
            success: false,
            message: 'Invalid credential ID',
          }, 400);
        }
        
        // Validate request
        const validation = z.object({ name: z.string().min(1) }).safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Update credential name
        const result = await webauthnService.updateCredentialName(
          credentialId,
          user.id,
          validation.data.name
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        console.error('Error updating credential name:', error);
        throw new HTTPException(500, { message: 'Failed to update credential name' });
      }
    }
  ); 