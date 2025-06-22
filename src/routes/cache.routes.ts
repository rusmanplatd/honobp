import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as cacheController from '../controllers/cache.controller';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';

// Create router
const router = new OpenAPIHono();

// Schema definitions
const cacheItemResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
});

const cacheKeysResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(z.string()).optional(),
  message: z.string().optional()
});

const cacheStatsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    hits: z.number(),
    misses: z.number(),
    sets: z.number(),
    deletes: z.number(),
    hitRate: z.number(),
    size: z.number().optional(),
    keys: z.number().optional(),
    type: z.string().optional()
  }).optional(),
  message: z.string().optional()
});

const cacheTagResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    tag: z.string(),
    count: z.number()
  }).optional()
});

const cacheSetRequestSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.any(),
  ttl: z.number().int().positive().optional(),
  tags: z.array(z.string()).optional(),
});

// Apply permission middleware to all routes except dashboard
router.use('/dashboard', permissionMiddleware('cache:view'));
router.get('/dashboard', cacheController.renderCacheDashboard);

// Apply admin permission middleware to management routes
router.use('*', permissionMiddleware('cache:admin'));

// Define routes with OpenAPI documentation
router.openapi(
  createRoute({
    method: 'get',
    path: '/keys',
    tags: ['Cache'],
    summary: 'List cache keys',
    description: 'Returns all cache keys matching a pattern',
    request: {
      query: z.object({
        pattern: z.string().min(1).max(255),
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache keys retrieved successfully',
        content: {
          'application/json': {
            schema: cacheKeysResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheKeysResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.listCacheKeys
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/stats',
    tags: ['Cache'],
    summary: 'Get cache statistics',
    description: 'Returns statistics about the cache',
    request: {
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache statistics retrieved successfully',
        content: {
          'application/json': {
            schema: cacheStatsResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheStatsResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.getCacheStats
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/tag/:tag',
    tags: ['Cache'],
    summary: 'Invalidate cache by tag',
    description: 'Invalidates all cache items with the specified tag',
    request: {
      params: z.object({
        tag: z.string().min(1).max(255)
      }),
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache invalidated successfully',
        content: {
          'application/json': {
            schema: cacheTagResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheTagResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.invalidateCacheByTag
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/:key',
    tags: ['Cache'],
    summary: 'Get cache item',
    description: 'Retrieves a cache item by key',
    request: {
      params: z.object({
        key: z.string().min(1).max(255)
      }),
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache item retrieved successfully',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      },
      404: {
        description: 'Cache item not found',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.getCacheItem
);

router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Cache'],
    summary: 'Set cache item',
    description: 'Sets a cache item with the specified key and value',
    request: {
      body: {
        content: {
          'application/json': {
            schema: cacheSetRequestSchema
          }
        }
      },
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache item set successfully',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.setCacheItem
);

router.openapi(
  createRoute({
    method: 'delete',
    path: '/tag/:tag',
    tags: ['Cache'],
    summary: 'Delete cache items by tag',
    description: 'Deletes all cache items with the specified tag',
    request: {
      params: z.object({
        tag: z.string().min(1).max(255)
      }),
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache items deleted successfully',
        content: {
          'application/json': {
            schema: cacheTagResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheTagResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.invalidateCacheByTag
);

router.openapi(
  createRoute({
    method: 'delete',
    path: '/:key',
    tags: ['Cache'],
    summary: 'Delete cache item',
    description: 'Deletes a cache item by key',
    request: {
      params: z.object({
        key: z.string().min(1).max(255)
      }),
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache item deleted successfully',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.deleteCacheItem
);

router.openapi(
  createRoute({
    method: 'delete',
    path: '/',
    tags: ['Cache'],
    summary: 'Flush cache',
    description: 'Deletes all cache items',
    request: {
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache flushed successfully',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheItemResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.flushCache
);

router.openapi(
  createRoute({
    method: 'delete',
    path: '/tag/:tag',
    tags: ['Cache'],
    summary: 'Invalidate cache by tag',
    description: 'Invalidates all cache items with the specified tag',
    request: {
      params: z.object({
        tag: z.string().min(1).max(255)
      }),
      query: z.object({
        namespace: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Cache invalidated successfully',
        content: {
          'application/json': {
            schema: cacheTagResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: cacheTagResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  cacheController.invalidateCacheByTag
);

export default router; 