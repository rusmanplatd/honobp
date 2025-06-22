import { OpenAPIHono } from '@hono/zod-openapi';
import { env } from '../config/env';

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
  paths: {
    '/health': {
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
    },
    '/livez': {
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
    },
    '/readyz': {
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
    },
    '/metrics': {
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
    },
    '/api/observability/traces': {
      get: {
        summary: 'Get tracing configuration',
        description: 'Returns the current tracing configuration',
        tags: ['observability'],
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Tracing configuration',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/TracingConfig',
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
    },
    '/api/notifications': {
      get: {
        summary: 'Get user notifications',
        description: 'Returns a list of notifications for the authenticated user',
        tags: ['notifications'],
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
          {
            name: 'status',
            in: 'query',
            description: 'Filter by notification status',
            schema: {
              type: 'string',
              enum: ['unread', 'read'],
            },
          },
        ],
        responses: {
          '200': {
            description: 'List of notifications',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    notifications: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/Notification',
                      },
                    },
                    pagination: {
                      type: 'object',
                      properties: {
                        page: {
                          type: 'integer',
                          example: 1,
                        },
                        limit: {
                          type: 'integer',
                          example: 10,
                        },
                        total: {
                          type: 'integer',
                          example: 25,
                        },
                        totalPages: {
                          type: 'integer',
                          example: 3,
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
        },
      },
    },
    '/api/notifications/unread-count': {
      get: {
        summary: 'Get unread notification count',
        description: 'Returns the count of unread notifications for the authenticated user',
        tags: ['notifications'],
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Unread notification count',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: {
                      type: 'integer',
                      example: 5,
                    },
                  },
                },
              },
            },
          },
          '401': {
            $ref: '#/components/responses/UnauthorizedError',
          },
        },
      },
    },
    '/api/notifications/{id}/read': {
      put: {
        summary: 'Mark notification as read',
        description: 'Marks a specific notification as read',
        tags: ['notifications'],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            description: 'Notification ID',
            required: true,
            schema: {
              type: 'integer',
            },
          },
        ],
        responses: {
          '200': {
            description: 'Notification marked as read',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: {
                      type: 'boolean',
                      example: true,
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
          '404': {
            $ref: '#/components/responses/NotFoundError',
          },
        },
      },
    },
    '/api/notifications/mark-all-read': {
      put: {
        summary: 'Mark all notifications as read',
        description: 'Marks all notifications as read for the authenticated user',
        tags: ['notifications'],
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'All notifications marked as read',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: {
                      type: 'boolean',
                      example: true,
                    },
                  },
                },
              },
            },
          },
          '401': {
            $ref: '#/components/responses/UnauthorizedError',
          },
        },
      },
    },
    '/api/notifications/preferences': {
      get: {
        summary: 'Get notification preferences',
        description: 'Returns notification preferences for the authenticated user',
        tags: ['notifications'],
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Notification preferences',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    preferences: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/NotificationPreference',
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
        },
      },
      put: {
        summary: 'Update notification preferences',
        description: 'Updates notification preferences for the authenticated user',
        tags: ['notifications'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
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
                },
                required: ['category', 'channels', 'enabled'],
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Notification preferences updated',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    preference: {
                      $ref: '#/components/schemas/NotificationPreference',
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
        },
      },
    },
  },
};

// Create OpenAPI Hono instance
export function createOpenAPIApp() {
  return new OpenAPIHono();
} 