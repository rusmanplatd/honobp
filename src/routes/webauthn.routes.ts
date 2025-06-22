import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import {
  getRegistrationOptions,
  verifyRegistration,
  getAuthenticationOptions,
  verifyAuthentication,
  getUserCredentials,
  deleteCredential,
  updateCredentialName,
  registerCredentialSchema,
  verifyRegistrationSchema,
  authenticateSchema,
  registrationOptionsResponseSchema,
  verifyRegistrationResponseSchema,
  authenticationOptionsResponseSchema,
  verifyAuthenticationResponseSchema,
  credentialsResponseSchema,
  successResponseSchema
} from '../controllers/webauthn.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';

const router = new OpenAPIHono();

// Apply tenant middleware
router.use('/*', tenantMiddleware);

// Apply authentication middleware to most routes except public authentication
router.use('/authenticate/verify', tenantMiddleware);
router.use('/register/*', authMiddleware);
router.use('/credentials/*', authMiddleware);
router.use('/authenticate/options', authMiddleware);

// Registration options
router.openapi(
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
  getRegistrationOptions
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
    verifyRegistration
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
    getAuthenticationOptions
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
    verifyAuthentication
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
    getUserCredentials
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
    deleteCredential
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
    updateCredentialName
  );

// Mount WebAuthn routes
router.route('/', router);

export default router; 