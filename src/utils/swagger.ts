import { OpenAPIHono } from '@hono/zod-openapi';
import { env } from '../config/env';
import { Hono } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './observability';

// Create a base OpenAPI document
export const swaggerDoc = {
  openapi: '3.0.0',
  info: {
    title: 'HonoBP API',
    version: '1.1.0',
    description: 'API documentation for HonoBP - A Hono boilerplate with multi-tenancy, authentication, and more',
    contact: {
      name: 'API Support',
      url: 'https://github.com/yourusername/honobp',
      email: 'support@example.com',
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT',
    },
  },
  servers: [
    {
      url: env.APP_URL || 'http://localhost:3000',
      description: 'API Server',
    },
  ],
  tags: [
    { name: 'auth', description: 'Authentication endpoints' },
    { name: 'users', description: 'User management' },
    { name: 'roles', description: 'Role management' },
    { name: 'permissions', description: 'Permission management' },
    { name: 'tenants', description: 'Tenant management' },
    { name: 'profile', description: 'User profile management' },
    { name: 'mfa', description: 'Multi-factor authentication' },
    { name: 'webauthn', description: 'WebAuthn operations' },
    { name: 'sso', description: 'Single Sign-On operations' },
    { name: 'health', description: 'Health check endpoints' },
    { name: 'metrics', description: 'Metrics endpoints' },
    { name: 'observability', description: 'Observability endpoints' },
    { name: 'notifications', description: 'Notification management' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      apiKey: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: false,
          },
          error: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                example: 'VALIDATION_ERROR',
              },
              message: {
                type: 'string',
                example: 'Invalid input data',
              },
              code: {
                type: 'string',
                example: 'INVALID_INPUT',
              },
              details: {
                type: 'object',
                additionalProperties: true,
              },
              path: {
                type: 'string',
                example: '/api/users',
              },
            },
            required: ['type', 'message'],
          },
          requestId: {
            type: 'string',
            example: '1a2b3c4d-5e6f-7g8h-9i0j-1k2l3m4n5o6p',
          },
        },
        required: ['success', 'error'],
      },
      HealthResponse: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['UP', 'DOWN', 'DEGRADED'],
            example: 'UP',
          },
          timestamp: {
            type: 'string',
            format: 'date-time',
            example: '2023-01-01T00:00:00.000Z',
          },
          version: {
            type: 'string',
            example: '1.1.0',
          },
          environment: {
            type: 'string',
            example: 'production',
          },
          components: {
            type: 'object',
            additionalProperties: {
              type: 'object',
              properties: {
                status: {
                  type: 'string',
                  enum: ['UP', 'DOWN', 'DEGRADED'],
                },
                details: {
                  type: 'object',
                  additionalProperties: true,
                },
              },
              required: ['status'],
            },
          },
        },
        required: ['status', 'timestamp'],
      },
      MetricsResponse: {
        type: 'string',
        description: 'Prometheus-formatted metrics',
        example: 'http_requests_total{method="GET",path="/api/users",status="200",tenant="default"} 10\nhttp_request_duration_ms_bucket{le="100",method="GET",path="/api/users",tenant="default"} 8\n',
      },
      TracingConfig: {
        type: 'object',
        properties: {
          enabled: {
            type: 'boolean',
            example: true,
          },
          exporter: {
            type: 'string',
            enum: ['console', 'jaeger', 'zipkin', 'otlp'],
            example: 'jaeger',
          },
          endpoint: {
            type: 'string',
            example: 'http://jaeger:14268/api/traces',
          },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id: {
            type: 'integer',
            example: 1,
          },
          userId: {
            type: 'integer',
            example: 123,
          },
          tenantId: {
            type: 'integer',
            example: 1,
          },
          templateId: {
            type: 'integer',
            example: 1,
          },
          title: {
            type: 'string',
            example: 'Welcome to our platform',
          },
          content: {
            type: 'string',
            example: 'Thank you for joining our platform. We hope you enjoy your experience.',
          },
          type: {
            type: 'string',
            enum: ['info', 'warning', 'error', 'success'],
            example: 'info',
          },
          status: {
            type: 'string',
            enum: ['unread', 'read'],
            example: 'unread',
          },
          metadata: {
            type: 'object',
            additionalProperties: true,
            example: { source: 'registration' },
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
            example: '2023-01-01T00:00:00.000Z',
          },
          readAt: {
            type: 'string',
            format: 'date-time',
            example: null,
          },
          expiresAt: {
            type: 'string',
            format: 'date-time',
            example: '2023-02-01T00:00:00.000Z',
          },
        },
        required: ['id', 'userId', 'title', 'content', 'type', 'status'],
      },
      NotificationTemplate: {
        type: 'object',
        properties: {
          id: {
            type: 'integer',
            example: 1,
          },
          name: {
            type: 'string',
            example: 'welcome-email',
          },
          description: {
            type: 'string',
            example: 'Welcome email for new users',
          },
          type: {
            type: 'string',
            enum: ['email', 'sms', 'in-app'],
            example: 'email',
          },
          subject: {
            type: 'string',
            example: 'Welcome to Our Platform',
          },
          content: {
            type: 'string',
            example: 'Hello {{name}}, welcome to our platform!',
          },
          variables: {
            type: 'array',
            items: {
              type: 'string',
            },
            example: ['name'],
          },
          tenantId: {
            type: 'integer',
            example: 1,
          },
          isSystem: {
            type: 'boolean',
            example: false,
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
            example: '2023-01-01T00:00:00.000Z',
          },
          updatedAt: {
            type: 'string',
            format: 'date-time',
            example: '2023-01-01T00:00:00.000Z',
          },
        },
        required: ['id', 'name', 'type', 'content'],
      },
      NotificationPreference: {
        type: 'object',
        properties: {
          id: {
            type: 'integer',
            example: 1,
          },
          userId: {
            type: 'integer',
            example: 123,
          },
          category: {
            type: 'string',
            example: 'security',
          },
          channels: {
            type: 'array',
            items: {
              type: 'string',
              enum: ['email', 'sms', 'push', 'in-app'],
            },
            example: ['email', 'in-app'],
          },
          enabled: {
            type: 'boolean',
            example: true,
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
            example: '2023-01-01T00:00:00.000Z',
          },
          updatedAt: {
            type: 'string',
            format: 'date-time',
            example: '2023-01-01T00:00:00.000Z',
          },
        },
        required: ['id', 'userId', 'category', 'channels', 'enabled'],
      },
    },
    responses: {
      UnauthorizedError: {
        description: 'Authentication information is missing or invalid',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      ForbiddenError: {
        description: 'User does not have permission to access the resource',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      NotFoundError: {
        description: 'The specified resource was not found',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      ValidationError: {
        description: 'The request data failed validation',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
      ServerError: {
        description: 'An internal server error occurred',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/Error',
            },
          },
        },
      },
    },
  },
  paths: {},
};

/**
 * Collect all OpenAPI routes from the application
 * This function scans all route files and collects their OpenAPI routes
 * to generate a complete OpenAPI specification
 */
export async function collectOpenAPIRoutes() {
  try {
    logger.info('Collecting OpenAPI routes...');
    
    // Get all route files
    const routesDir = path.join(process.cwd(), 'src', 'routes');
    const routeFiles = fs.readdirSync(routesDir)
      .filter(file => file.endsWith('.routes.ts') && file !== 'index.ts');
    
    logger.info(`Found ${routeFiles.length} route files`);
    
    // Ensure paths object is initialized
    if (!swaggerDoc.paths) {
      swaggerDoc.paths = {};
    }
    
    // Add health routes manually (these are well-defined and important)
    swaggerDoc.paths['/api/health'] = {
      get: {
        summary: 'Get detailed health status',
        description: 'Returns detailed health status of the application and its dependencies',
        tags: ['health'],
        responses: {
          '200': {
            description: 'Health check successful',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/HealthResponse',
                },
              },
            },
          },
          '503': {
            description: 'Service unavailable',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/HealthResponse',
                },
              },
            },
          },
        },
      },
    };
    
    swaggerDoc.paths['/api/health/livez'] = {
      get: {
        summary: 'Liveness probe',
        description: 'Kubernetes-compatible liveness probe endpoint',
        tags: ['health'],
        responses: {
          '200': {
            description: 'Application is alive',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'UP',
                    },
                    timestamp: {
                      type: 'string',
                      format: 'date-time',
                    },
                  },
                },
              },
            },
          },
        },
      },
    };
    
    swaggerDoc.paths['/api/health/readyz'] = {
      get: {
        summary: 'Readiness probe',
        description: 'Kubernetes-compatible readiness probe endpoint',
        tags: ['health'],
        responses: {
          '200': {
            description: 'Application is ready to receive traffic',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'UP',
                    },
                    timestamp: {
                      type: 'string',
                      format: 'date-time',
                    },
                  },
                },
              },
            },
          },
          '503': {
            description: 'Application is not ready to receive traffic',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'DOWN',
                    },
                    timestamp: {
                      type: 'string',
                      format: 'date-time',
                    },
                    error: {
                      type: 'string',
                    },
                  },
                },
              },
            },
          },
        },
      },
    };
    
    // Add metrics route
    swaggerDoc.paths['/api/metrics'] = {
      get: {
        summary: 'Get Prometheus metrics',
        description: 'Returns application metrics in Prometheus format',
        tags: ['metrics', 'observability'],
        responses: {
          '200': {
            description: 'Metrics in Prometheus format',
            content: {
              'text/plain': {
                schema: {
                  $ref: '#/components/schemas/MetricsResponse',
                },
              },
            },
          },
          '404': {
            description: 'Metrics are disabled',
            content: {
              'text/plain': {
                schema: {
                  type: 'string',
                  example: 'Metrics disabled',
                },
              },
            },
          },
        },
      },
    };
    
    // Add routes for each controller
    // Auth routes
    addAuthRoutes();
    
    // User routes
    addUserRoutes();
    
    // Role routes
    addRoleRoutes();
    
    // Permission routes
    addPermissionRoutes();
    
    // Tenant routes
    addTenantRoutes();
    
    // MFA routes
    addMFARoutes();
    
    // Notification routes
    addNotificationRoutes();
    
    // Profile routes
    addProfileRoutes();
    
    // Email verification routes
    addEmailVerificationRoutes();
    
    // Password routes
    addPasswordRoutes();
    
    // WebAuthn routes
    addWebAuthnRoutes();
    
    // SSO routes
    addSSORoutes();
    
    // Observability routes
    addObservabilityRoutes();
    
    // User preferences routes
    addUserPreferencesRoutes();
    
    // Tenant feature routes
    addTenantFeatureRoutes();
    
    logger.info('Finished collecting OpenAPI routes');
    return swaggerDoc;
  } catch (error) {
    logger.error('Error collecting OpenAPI routes:', error);
    throw error;
  }
}

// Helper functions to add routes for each controller
function addAuthRoutes() {
  swaggerDoc.paths['/api/auth/login'] = {
    post: {
      summary: 'Login user',
      description: 'Authenticate a user and return a JWT token',
      tags: ['auth'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                email: {
                  type: 'string',
                  format: 'email',
                },
                password: {
                  type: 'string',
                },
                rememberDevice: {
                  type: 'boolean',
                  default: false,
                },
              },
              required: ['email', 'password'],
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Login successful',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: {
                    type: 'boolean',
                  },
                  accessToken: {
                    type: 'string',
                  },
                  refreshToken: {
                    type: 'string',
                  },
                  user: {
                    type: 'object',
                    properties: {
                      id: {
                        type: 'number',
                      },
                      name: {
                        type: 'string',
                      },
                      email: {
                        type: 'string',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/Error',
              },
            },
          },
        },
        '401': {
          description: 'Authentication failed',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/Error',
              },
            },
          },
        },
      },
    },
  };
  
  swaggerDoc.paths['/api/auth/register'] = {
    post: {
      summary: 'Register a new user',
      description: 'Register a new user for the current tenant',
      tags: ['auth'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                  minLength: 3,
                  maxLength: 255,
                },
                email: {
                  type: 'string',
                  format: 'email',
                },
                password: {
                  type: 'string',
                  minLength: 6,
                },
              },
              required: ['name', 'email', 'password'],
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'User registered successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: {
                    type: 'boolean',
                  },
                  data: {
                    type: 'object',
                    properties: {
                      user: {
                        type: 'object',
                        properties: {
                          id: {
                            type: 'number',
                          },
                          name: {
                            type: 'string',
                          },
                          email: {
                            type: 'string',
                          },
                        },
                      },
                      token: {
                        type: 'string',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/Error',
              },
            },
          },
        },
      },
    },
  };
  
  // Add more auth routes as needed
}

function addUserRoutes() {
  swaggerDoc.paths['/api/users'] = {
    get: {
      summary: 'Get all users',
      description: 'Returns a list of all users',
      tags: ['users'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'page',
          in: 'query',
          description: 'Page number',
          schema: {
            type: 'integer',
            default: 1,
          },
        },
        {
          name: 'limit',
          in: 'query',
          description: 'Number of items per page',
          schema: {
            type: 'integer',
            default: 10,
          },
        },
      ],
      responses: {
        '200': {
          description: 'List of users',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  users: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: {
                          type: 'number',
                        },
                        name: {
                          type: 'string',
                        },
                        email: {
                          type: 'string',
                        },
                      },
                    },
                  },
                  pagination: {
                    type: 'object',
                    properties: {
                      page: {
                        type: 'number',
                      },
                      limit: {
                        type: 'number',
                      },
                      total: {
                        type: 'number',
                      },
                      totalPages: {
                        type: 'number',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '401': {
          $ref: '#/components/responses/UnauthorizedError',
        },
        '403': {
          $ref: '#/components/responses/ForbiddenError',
        },
      },
    },
    post: {
      summary: 'Create a new user',
      description: 'Creates a new user',
      tags: ['users'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                },
                email: {
                  type: 'string',
                  format: 'email',
                },
                password: {
                  type: 'string',
                },
                roles: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                },
              },
              required: ['name', 'email', 'password'],
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'User created successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: {
                    type: 'boolean',
                  },
                  data: {
                    type: 'object',
                    properties: {
                      user: {
                        type: 'object',
                        properties: {
                          id: {
                            type: 'number',
                          },
                          name: {
                            type: 'string',
                          },
                          email: {
                            type: 'string',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          $ref: '#/components/responses/ValidationError',
        },
        '401': {
          $ref: '#/components/responses/UnauthorizedError',
        },
        '403': {
          $ref: '#/components/responses/ForbiddenError',
        },
      },
    },
  };
  
  // Add more user routes as needed
}

// Add placeholder functions for other controllers
function addRoleRoutes() {
  // Add role routes
}

function addPermissionRoutes() {
  // Add permission routes
}

function addTenantRoutes() {
  // Add tenant routes
}

function addMFARoutes() {
  // Add MFA routes
}

function addNotificationRoutes() {
  // Add notification routes
}

function addProfileRoutes() {
  // Add profile routes
}

function addEmailVerificationRoutes() {
  // Add email verification routes
}

function addPasswordRoutes() {
  // Add password routes
}

function addWebAuthnRoutes() {
  // Add WebAuthn routes
}

function addSSORoutes() {
  // Add SSO routes
}

function addObservabilityRoutes() {
  // Add observability routes
}

function addUserPreferencesRoutes() {
  // Add user preferences routes
}

function addTenantFeatureRoutes() {
  // Add tenant feature routes
}

// Create OpenAPI app
export function createOpenAPIApp() {
  return new OpenAPIHono();
} 