import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";
import * as projectController from "../controllers/project.controller";
import {
  // Import schemas from schema file
  projectSchema,
  createProjectSchema,
  updateProjectSchema,
  projectIdParamSchema,
  projectResponseSchema,
  projectsResponseSchema,
  featureStatusResponseSchema,
  serviceSchema,
  servicesResponseSchema,
  errorResponseSchema,
} from "../schemas/project.schema";

const router = new OpenAPIHono();

// Apply authentication and tenant middleware to all routes
router.use("/*", authMiddleware());
router.use("/*", tenantMiddleware());

// Schemas imported from controller

// Get all projects
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Projects"],
    summary: "Get all projects",
    description: "Returns all projects for the current tenant",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Projects retrieved successfully",
        content: {
          "application/json": {
            schema: projectsResponseSchema,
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
  projectController.getProjects,
);

// Get project images feature status
router.openapi(
  createRoute({
    method: "get",
    path: "/features/images/status",
    tags: ["Projects"],
    summary: "Get project images feature status",
    description: "Returns the status of the project images feature",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Feature status retrieved successfully",
        content: {
          "application/json": {
            schema: featureStatusResponseSchema,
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
  projectController.getProjectImagesFeatureStatus,
);

// Toggle project images feature
router.openapi(
  createRoute({
    method: "post",
    path: "/features/images/toggle",
    tags: ["Projects"],
    summary: "Toggle project images feature",
    description: "Toggles the project images feature on/off",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Feature toggled successfully",
        content: {
          "application/json": {
            schema: featureStatusResponseSchema,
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
  projectController.toggleProjectImagesFeature,
);

// Get project by ID
router.openapi(
  createRoute({
    method: "get",
    path: "/:id",
    tags: ["Projects"],
    summary: "Get project by ID",
    description: "Returns a specific project by its ID",
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
    },
    responses: {
      200: {
        description: "Project retrieved successfully",
        content: {
          "application/json": {
            schema: projectResponseSchema,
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
        description: "Project not found",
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
  projectController.getProjectById,
);

// Get services for a project
router.openapi(
  createRoute({
    method: "get",
    path: "/:id/services",
    tags: ["Projects"],
    summary: "Get project services",
    description: "Returns all services associated with a specific project",
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
    },
    responses: {
      200: {
        description: "Project services retrieved successfully",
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
      404: {
        description: "Project not found",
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
  projectController.getProjectServices,
);

// Create new project
router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Projects"],
    summary: "Create new project",
    description: "Creates a new project for the current tenant",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: createProjectSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: "Project created successfully",
        content: {
          "application/json": {
            schema: projectResponseSchema,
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
  projectController.createProject,
);

// Update project
router.openapi(
  createRoute({
    method: "put",
    path: "/:id",
    tags: ["Projects"],
    summary: "Update project",
    description: "Updates an existing project",
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: updateProjectSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Project updated successfully",
        content: {
          "application/json": {
            schema: projectResponseSchema,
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
        description: "Project not found",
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
  projectController.updateProject,
);

// Delete project
router.openapi(
  createRoute({
    method: "delete",
    path: "/:id",
    tags: ["Projects"],
    summary: "Delete project",
    description: "Deletes an existing project",
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
    },
    responses: {
      200: {
        description: "Project deleted successfully",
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
        description: "Project not found",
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
  projectController.deleteProject,
);

export default router;
