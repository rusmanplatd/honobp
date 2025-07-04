import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";
import * as serviceController from "../controllers/service.controller";
import {
  // Import schemas from schema file
  serviceSchema,
  createServiceSchema,
  updateServiceSchema,
  serviceIdParamSchema,
  serviceResponseSchema,
  servicesResponseSchema,
  categoriesResponseSchema,
  errorResponseSchema,
} from "../schemas/service.schema";

const router = new OpenAPIHono();

// Apply authentication and tenant middleware to all routes
router.use("/*", authMiddleware);
router.use("/*", tenantMiddleware());

// Schema definitions moved to controller

// Get all services
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Services"],
    summary: "Get all services",
    description: "Returns all services for the current tenant",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Services retrieved successfully",
        content: {
          "application/json": {
            schema: servicesResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.getServices,
);

// Get service categories
router.openapi(
  createRoute({
    method: "get",
    path: "/categories",
    tags: ["Services"],
    summary: "Get service categories",
    description: "Returns all service categories with counts",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Service categories retrieved successfully",
        content: {
          "application/json": {
            schema: categoriesResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.getServiceCategories,
);

// Seed default services
router.openapi(
  createRoute({
    method: "post",
    path: "/seed",
    tags: ["Services"],
    summary: "Seed default services",
    description: "Creates default services for the current tenant",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Default services seeded successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
              data: z.object({
                created: z.number().int(),
              }),
            }),
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.seedDefaultServices,
);

// Get service by ID
router.openapi(
  createRoute({
    method: "get",
    path: "/:id",
    tags: ["Services"],
    summary: "Get service by ID",
    description: "Returns a specific service by its ID",
    security: [{ bearerAuth: [] }],
    request: {
      params: serviceIdParamSchema,
    },
    responses: {
      200: {
        description: "Service retrieved successfully",
        content: {
          "application/json": {
            schema: serviceResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Service not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.getServiceById,
);

// Create new service
router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Services"],
    summary: "Create new service",
    description: "Creates a new service for the current tenant",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: createServiceSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: "Service created successfully",
        content: {
          "application/json": {
            schema: serviceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.createService,
);

// Update service
router.openapi(
  createRoute({
    method: "put",
    path: "/:id",
    tags: ["Services"],
    summary: "Update service",
    description: "Updates an existing service",
    security: [{ bearerAuth: [] }],
    request: {
      params: serviceIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: updateServiceSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Service updated successfully",
        content: {
          "application/json": {
            schema: serviceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Service not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.updateService,
);

// Delete service
router.openapi(
  createRoute({
    method: "delete",
    path: "/:id",
    tags: ["Services"],
    summary: "Delete service",
    description: "Deletes an existing service",
    security: [{ bearerAuth: [] }],
    request: {
      params: serviceIdParamSchema,
    },
    responses: {
      200: {
        description: "Service deleted successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
            }),
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Service not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  serviceController.deleteService,
);

export default router;
