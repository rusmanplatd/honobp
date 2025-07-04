import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import * as cacheController from "../controllers/cache.controller";
import { permissionMiddleware } from "../middlewares/permission";
import { z } from "zod";
import {
  // Import schemas from schema file
  cacheItemResponseSchema,
  cacheKeysResponseSchema,
  cacheStatsResponseSchema,
  cacheTagResponseSchema,
  cacheSetRequestSchema,
  listKeysQuerySchema,
  namespaceQuerySchema,
  tagParamsSchema,
  keyParamsSchema,
  cacheWarmingStatsResponseSchema,
  cacheWarmingTriggerResponseSchema,
  cacheDashboardResponseSchema,
} from "../schemas/cache.schema";

// Create router
const router = new OpenAPIHono();

// Schema definitions
// All schemas moved to controller

// Apply permission middleware to all routes except dashboard
router.use("/dashboard", permissionMiddleware("cache:view"));

// Cache dashboard route with OpenAPI documentation
router.openapi(
  createRoute({
    method: "get",
    path: "/dashboard",
    tags: ["Cache"],
    summary: "Get cache dashboard",
    description:
      "Returns cache dashboard data including statistics, recent activity, and performance metrics",
    responses: {
      200: {
        description: "Cache dashboard data retrieved successfully",
        content: {
          "application/json": {
            schema: cacheDashboardResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
            }),
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.renderCacheDashboard,
);

// Apply admin permission middleware to management routes
router.use("*", permissionMiddleware("cache:admin"));

// Define routes with OpenAPI documentation
router.openapi(
  createRoute({
    method: "get",
    path: "/keys",
    tags: ["Cache"],
    summary: "List cache keys",
    description: "Returns all cache keys matching a pattern",
    request: {
      query: listKeysQuerySchema,
    },
    responses: {
      200: {
        description: "Cache keys retrieved successfully",
        content: {
          "application/json": {
            schema: cacheKeysResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheKeysResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.listCacheKeys,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/stats",
    tags: ["Cache"],
    summary: "Get cache statistics",
    description: "Returns statistics about the cache",
    request: {
      query: z.object({
        namespace: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: "Cache statistics retrieved successfully",
        content: {
          "application/json": {
            schema: cacheStatsResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheStatsResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.getCacheStats,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/tag/:tag",
    tags: ["Cache"],
    summary: "Invalidate cache by tag",
    description: "Invalidates all cache items with the specified tag",
    request: {
      params: tagParamsSchema,
      query: namespaceQuerySchema,
    },
    responses: {
      200: {
        description: "Cache invalidated successfully",
        content: {
          "application/json": {
            schema: cacheTagResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheTagResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.invalidateCacheByTag,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/:key",
    tags: ["Cache"],
    summary: "Get cache item",
    description: "Retrieves a cache item by key",
    request: {
      params: keyParamsSchema,
      query: namespaceQuerySchema,
    },
    responses: {
      200: {
        description: "Cache item retrieved successfully",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
      404: {
        description: "Cache item not found",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.getCacheItem,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Cache"],
    summary: "Set cache item",
    description: "Sets a cache item with the specified key and value",
    request: {
      body: {
        content: {
          "application/json": {
            schema: cacheSetRequestSchema,
          },
        },
      },
      query: namespaceQuerySchema,
    },
    responses: {
      200: {
        description: "Cache item set successfully",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.setCacheItem,
);

router.openapi(
  createRoute({
    method: "delete",
    path: "/tag/:tag",
    tags: ["Cache"],
    summary: "Delete cache items by tag",
    description: "Deletes all cache items with the specified tag",
    request: {
      params: tagParamsSchema,
      query: namespaceQuerySchema,
    },
    responses: {
      200: {
        description: "Cache items deleted successfully",
        content: {
          "application/json": {
            schema: cacheTagResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheTagResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.invalidateCacheByTag,
);

router.openapi(
  createRoute({
    method: "delete",
    path: "/:key",
    tags: ["Cache"],
    summary: "Delete cache item",
    description: "Deletes a cache item by key",
    request: {
      params: keyParamsSchema,
      query: namespaceQuerySchema,
    },
    responses: {
      200: {
        description: "Cache item deleted successfully",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.deleteCacheItem,
);

router.openapi(
  createRoute({
    method: "delete",
    path: "/",
    tags: ["Cache"],
    summary: "Flush cache",
    description: "Deletes all cache items",
    request: {
      query: namespaceQuerySchema,
    },
    responses: {
      200: {
        description: "Cache flushed successfully",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheItemResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.flushCache,
);

router.openapi(
  createRoute({
    method: "delete",
    path: "/tag/:tag",
    tags: ["Cache"],
    summary: "Invalidate cache by tag",
    description: "Invalidates all cache items with the specified tag",
    request: {
      params: z.object({
        tag: z.string().min(1).max(255),
      }),
      query: z.object({
        namespace: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: "Cache invalidated successfully",
        content: {
          "application/json": {
            schema: cacheTagResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheTagResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.invalidateCacheByTag,
);

// Cache warming routes
router.openapi(
  createRoute({
    method: "post",
    path: "/warming/start",
    tags: ["Cache Warming"],
    summary: "Start cache warming",
    description: "Starts the intelligent cache warming process",
    responses: {
      200: {
        description: "Cache warming started successfully",
        content: {
          "application/json": {
            schema: cacheWarmingStatsResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheWarmingStatsResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.startCacheWarming,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/warming/stop",
    tags: ["Cache Warming"],
    summary: "Stop cache warming",
    description: "Stops the cache warming process",
    responses: {
      200: {
        description: "Cache warming stopped successfully",
        content: {
          "application/json": {
            schema: cacheWarmingStatsResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheWarmingStatsResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.stopCacheWarming,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/warming/stats",
    tags: ["Cache Warming"],
    summary: "Get cache warming statistics",
    description: "Returns statistics about the cache warming process",
    responses: {
      200: {
        description: "Cache warming statistics retrieved successfully",
        content: {
          "application/json": {
            schema: cacheWarmingStatsResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheWarmingStatsResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.getCacheWarmingStats,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/warming/trigger/:pattern",
    tags: ["Cache Warming"],
    summary: "Trigger cache warming for pattern",
    description: "Manually triggers cache warming for a specific pattern",
    request: {
      params: z.object({
        pattern: z.string().min(1).max(255),
      }),
    },
    responses: {
      200: {
        description: "Cache warming triggered successfully",
        content: {
          "application/json": {
            schema: cacheWarmingTriggerResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid pattern",
        content: {
          "application/json": {
            schema: cacheWarmingTriggerResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: cacheWarmingTriggerResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  cacheController.triggerCacheWarming,
);

export default router;
