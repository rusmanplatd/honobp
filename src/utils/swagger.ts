import { OpenAPIHono } from '@hono/zod-openapi';
import { env } from '../config/env';
import { Hono } from 'hono';
import { join, dirname } from 'path';
import { logger } from './observability';
import { jobOpenApiSchema } from '../routes/job.routes';
import { readdir, readFile } from 'fs/promises';

// Define OpenAPI document type
interface OpenAPIDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
    contact?: {
      name: string;
      url: string;
      email: string;
    };
    license?: {
      name: string;
      url: string;
    };
  };
  servers: Array<{
    url: string;
    description: string;
  }>;
  tags: Array<{
    name: string;
    description: string;
  }>;
  paths: Record<string, any>;
  components?: {
    securitySchemes?: Record<string, any>;
    schemas?: Record<string, any>;
    responses?: Record<string, any>;
    parameters?: Record<string, any>;
    examples?: Record<string, any>;
    requestBodies?: Record<string, any>;
    headers?: Record<string, any>;
    links?: Record<string, any>;
    callbacks?: Record<string, any>;
  };
}

// Create a base OpenAPI document
export const swaggerDoc: OpenAPIDocument = {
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
  ],
  paths: {},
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
};

/**
 * Collect all OpenAPI routes from the application
 * This function scans all route files and collects their OpenAPI routes
 * to generate a complete OpenAPI specification
 */
export async function collectOpenAPIRoutes(): Promise<OpenAPIDocument> {
  try {
    logger.info('Collecting OpenAPI routes...');
    
    // Get all route files
    const routesDir = join(process.cwd(), 'src', 'routes');
    const routeFiles = await readdir(routesDir)
      .then(files => files.filter(file => file.endsWith('.routes.ts') && file !== 'index.ts'));
    
    logger.info(`Found ${routeFiles.length} route files`);
    
    // Read the index.ts file to get the correct API paths
    const indexPath = join(routesDir, 'index.ts');
    const indexContent = await readFile(indexPath, 'utf8');
    const routePathMap: Record<string, string> = {};
    
    // Extract route paths from index.ts
    const routeRegex = /app\.route\(['"]([^'"]+)['"]\s*,\s*([^)]+)\)/g;
    let match;
    while ((match = routeRegex.exec(indexContent)) !== null) {
      const apiPath = match[1];
      const routeVar = match[2].trim();
      
      // Map route variable name to API path
      routePathMap[routeVar] = apiPath;
    }
    
    // Create a mapping from route file name to API path
    const routeFileToApiPathMap: Record<string, string> = {};
    for (const routeFile of routeFiles) {
      const routeName = routeFile.replace('.routes.ts', '');
      
      // Find the matching route variable in the routePathMap
      for (const [routeVar, apiPath] of Object.entries(routePathMap)) {
        // Convert route file name to match possible variable names
        // e.g., 'user-preferences.routes.ts' -> 'userPreferencesRoutes'
        const camelCaseName = routeName.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
        
        if (routeVar === `${routeName}Routes` || routeVar === `${camelCaseName}Routes`) {
          routeFileToApiPathMap[routeFile] = apiPath;
          break;
        }
      }
      
      // If no match found, use default pattern
      if (!routeFileToApiPathMap[routeFile]) {
        routeFileToApiPathMap[routeFile] = `/api/${routeName}`;
      }
    }
    
    // Ensure paths object is initialized
    if (!swaggerDoc.paths) {
      swaggerDoc.paths = {};
    }
    
    // Special case for job routes with explicit schema
    if (jobOpenApiSchema && jobOpenApiSchema.paths) {
      const jobApiPath = routeFileToApiPathMap['job.routes.ts'] || '/api/job';
      
      // Add job paths
      for (const [path, methods] of Object.entries(jobOpenApiSchema.paths)) {
        const fullPath = path === '/' 
          ? jobApiPath 
          : `${jobApiPath}${path}`;
          
        swaggerDoc.paths[fullPath] = methods;
      }
      
      // Add job schemas
      if (jobOpenApiSchema.components && jobOpenApiSchema.components.schemas) {
        if (!swaggerDoc.components) {
          swaggerDoc.components = {
            securitySchemes: {},
            schemas: {},
            responses: {},
            parameters: {},
            examples: {},
            requestBodies: {},
            headers: {},
            links: {},
            callbacks: {}
          };
        }
        
        if (!swaggerDoc.components.schemas) {
          swaggerDoc.components.schemas = {};
        }
        
        for (const [schemaName, schema] of Object.entries(jobOpenApiSchema.components.schemas)) {
          swaggerDoc.components.schemas[schemaName] = schema;
        }
      }
    }
    
    // Dynamically import and collect routes from all controller files
    for (const routeFile of routeFiles) {
      try {
        // Skip job routes as we've already handled them
        if (routeFile === 'job.routes.ts') {
          continue;
        }
        
        // Extract route name without extension (e.g., 'auth.routes.ts' -> 'auth')
        const routeName = routeFile.replace('.routes.ts', '');
        
        // Get the correct API path from the mapping
        const apiPrefix = routeFileToApiPathMap[routeFile];
        
        // Import the route file first to get the OpenAPIHono instance
        const routePath = join(routesDir, routeFile.replace('.ts', ''));
        const routeModule = await import(routePath);
        
        // Check if the route module exports an OpenAPIHono instance
        const routeDefault = routeModule.default;
        
        if (routeDefault && typeof routeDefault.getOpenAPIDocument === 'function') {
          // Get OpenAPI document from the route instance
          const routeOpenAPI = routeDefault.getOpenAPIDocument() as Partial<OpenAPIDocument>;
          
          // Merge paths from the route's OpenAPI document into the main document
          if (routeOpenAPI && routeOpenAPI.paths) {
            for (const [path, methods] of Object.entries(routeOpenAPI.paths)) {
              const fullPath = path.startsWith('/') 
                ? `${apiPrefix}${path}` 
                : `${apiPrefix}/${path}`;
                
              swaggerDoc.paths[fullPath] = methods;
            }
            
            // Merge components if they exist
            if (routeOpenAPI.components) {
              // Ensure components object exists
              if (!swaggerDoc.components) {
                swaggerDoc.components = {
                  securitySchemes: {},
                  schemas: {},
                  responses: {},
                  parameters: {},
                  examples: {},
                  requestBodies: {},
                  headers: {},
                  links: {},
                  callbacks: {}
                };
              }
              
              // Merge schemas
              if (routeOpenAPI.components.schemas) {
                if (!swaggerDoc.components.schemas) {
                  swaggerDoc.components.schemas = {};
                }
                
                const sourceSchemas = routeOpenAPI.components.schemas as Record<string, unknown>;
                Object.assign(swaggerDoc.components.schemas, sourceSchemas);
              }
              
              // Merge other component types as needed
              ['responses', 'parameters', 'examples', 'requestBodies', 'headers', 'links', 'callbacks'].forEach((componentType) => {
                const key = componentType as keyof typeof routeOpenAPI.components;
                if (routeOpenAPI.components && routeOpenAPI.components[key]) {
                  if (!swaggerDoc.components) {
                    swaggerDoc.components = {
                      securitySchemes: {},
                      schemas: {},
                      responses: {},
                      parameters: {},
                      examples: {},
                      requestBodies: {},
                      headers: {},
                      links: {},
                      callbacks: {}
                    };
                  }
                  
                  if (!swaggerDoc.components[key]) {
                    swaggerDoc.components[key] = {};
                  }
                  
                  const source = routeOpenAPI.components[key] as Record<string, unknown>;
                  const target = swaggerDoc.components[key] as Record<string, unknown>;
                  Object.assign(target, source);
                }
              });
            }
          } else {
            logger.warn(`No OpenAPI paths found in ${routeName} routes`);
          }
        } else {
          // If the route file doesn't export an OpenAPIHono instance directly,
          // try to import from the controller
          try {
            // Import the controller file that contains the OpenAPIHono instance
            const controllerPath = join(process.cwd(), 'src', 'controllers', routeName + '.controller');
            const controllerModule = await import(controllerPath);
            
            // Get the OpenAPIHono instance - try different naming patterns
            let routeInstance = controllerModule[`${routeName}Routes`] as OpenAPIHono<any, any>;
            
            // If not found with the standard pattern, try alternative patterns
            if (!routeInstance) {
              // For hyphenated names like 'email-verification', try both patterns
              if (routeName.includes('-')) {
                // Try camelCase version (emailVerificationRoutes)
                const camelCaseName = routeName.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
                routeInstance = controllerModule[`${camelCaseName}Routes`] as OpenAPIHono<any, any>;
              }
            }
            
            if (routeInstance && typeof routeInstance.getOpenAPIDocument === 'function') {
              // Get OpenAPI document from the route instance
              const routeOpenAPI = routeInstance.getOpenAPIDocument() as Partial<OpenAPIDocument>;
              
              // Merge paths from the route's OpenAPI document into the main document
              if (routeOpenAPI && routeOpenAPI.paths) {
                for (const [path, methods] of Object.entries(routeOpenAPI.paths)) {
                  const fullPath = path.startsWith('/') 
                    ? `${apiPrefix}${path}` 
                    : `${apiPrefix}/${path}`;
                    
                  swaggerDoc.paths[fullPath] = methods;
                }
                
                // Merge components if they exist
                if (routeOpenAPI.components) {
                  // Ensure components object exists
                  if (!swaggerDoc.components) {
                    swaggerDoc.components = {
                      securitySchemes: {},
                      schemas: {},
                      responses: {},
                      parameters: {},
                      examples: {},
                      requestBodies: {},
                      headers: {},
                      links: {},
                      callbacks: {}
                    };
                  }
                  
                  // Merge schemas
                  if (routeOpenAPI.components.schemas) {
                    if (!swaggerDoc.components.schemas) {
                      swaggerDoc.components.schemas = {};
                    }
                    
                    const sourceSchemas = routeOpenAPI.components.schemas as Record<string, unknown>;
                    Object.assign(swaggerDoc.components.schemas, sourceSchemas);
                  }
                  
                  // Merge other component types as needed
                  ['responses', 'parameters', 'examples', 'requestBodies', 'headers', 'links', 'callbacks'].forEach((componentType) => {
                    const key = componentType as keyof typeof routeOpenAPI.components;
                    if (routeOpenAPI.components && routeOpenAPI.components[key]) {
                      if (!swaggerDoc.components) {
                        swaggerDoc.components = {
                          securitySchemes: {},
                          schemas: {},
                          responses: {},
                          parameters: {},
                          examples: {},
                          requestBodies: {},
                          headers: {},
                          links: {},
                          callbacks: {}
                        };
                      }
                      
                      if (!swaggerDoc.components[key]) {
                        swaggerDoc.components[key] = {};
                      }
                      
                      const source = routeOpenAPI.components[key] as Record<string, unknown>;
                      const target = swaggerDoc.components[key] as Record<string, unknown>;
                      Object.assign(target, source);
                    }
                  });
                }
              } else {
                logger.warn(`No OpenAPI paths found in ${routeName} controller`);
              }
            } else {
              logger.warn(`No OpenAPIHono instance found in ${routeName} controller`);
            }
          } catch (error) {
            logger.error(`Error processing controller file for ${routeName}:`, { error });
          }
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        const errorStack = error instanceof Error ? error.stack : undefined;
        logger.error(`Error processing route file ${routeFile}:`, {
          error: errorMessage,
          stack: errorStack,
          details: `Failed to process route file. This could be due to syntax errors, missing exports, or incompatible types.`
        });
        
        // Continue processing other routes instead of failing completely
        continue;
      }
    }
    
    logger.info('Finished collecting OpenAPI routes');
    return swaggerDoc;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorStack = error instanceof Error ? error.stack : undefined;
    logger.error('Error collecting OpenAPI routes:', {
      error: errorMessage,
      stack: errorStack,
      details: 'Failed to collect OpenAPI routes. Check for syntax errors in route files or invalid OpenAPI schemas.'
    });
    throw error;
  }
}

// Create OpenAPI app
export function createOpenAPIApp() {
  return new OpenAPIHono();
} 