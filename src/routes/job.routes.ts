import * as jobController from "../controllers/job.controller";
import { authMiddleware } from "../middlewares/auth";
import {
  permissionMiddleware,
  anyPermissionMiddleware,
} from "../middlewares/permission";
import { contextPermissionMiddleware } from "../middlewares/contextPermission";
import { JobStatus } from "../utils/queue";
import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { checkResourceAccess } from "../utils/permissionUtils";
import { z } from "zod";
import {
  queueParamSchema,
  jobParamSchema,
  jobStatusParamSchema,
  paginationQuerySchema,
  queuesResponseSchema,
  queueDetailsResponseSchema,
  jobsResponseSchema,
  jobDetailsResponseSchema,
  tenantJobsResponseSchema,
  createJobSchema,
  createJobResponseSchema,
  successResponseSchema,
  errorResponseSchema,
} from "../schemas/job.schema";

// Create router
const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use("*", authMiddleware());

// Apply permission middleware to specific routes
router.use(
  "/",
  contextPermissionMiddleware("admin.jobs.view", (c) => ({
    tenantId: c.get("tenantId"),
    action: "view",
    resource: "jobs",
  })),
);

router.use(
  "/:queueName",
  contextPermissionMiddleware("admin.jobs.view", (c) => ({
    tenantId: c.get("tenantId"),
    queueName: c.req.param("queueName"),
    action: "view",
    resource: "jobs",
  })),
);

router.use(
  "/:queueName/jobs/:status",
  contextPermissionMiddleware("admin.jobs.view", (c) => ({
    tenantId: c.get("tenantId"),
    queueName: c.req.param("queueName"),
    status: c.req.param("status"),
    action: "view",
    resource: "jobs",
  })),
);

router.use(
  "/:queueName/jobs/:jobId/details",
  contextPermissionMiddleware("admin.jobs.view", (c) => ({
    tenantId: c.get("tenantId"),
    queueName: c.req.param("queueName"),
    jobId: c.req.param("jobId"),
    action: "view",
    resource: "jobs",
  })),
);

router.use(
  "/:queueName/jobs/:jobId/retry",
  contextPermissionMiddleware("admin.jobs.manage", (c) => ({
    tenantId: c.get("tenantId"),
    queueName: c.req.param("queueName"),
    jobId: c.req.param("jobId"),
    action: "retry",
    resource: "jobs",
  })),
);

router.use(
  "/:queueName/jobs/:jobId",
  contextPermissionMiddleware("admin.jobs.manage", (c) => ({
    tenantId: c.get("tenantId"),
    queueName: c.req.param("queueName"),
    jobId: c.req.param("jobId"),
    action: "delete",
    resource: "jobs",
  })),
);

router.use(
  "/tenant/:tenantId",
  contextPermissionMiddleware("tenant.jobs.view", (c) => ({
    tenantId: parseInt(c.req.param("tenantId")),
    userTenantId: c.get("tenantId"),
    action: "view",
    resource: "tenant-jobs",
  })),
);

// Queue management routes with OpenAPI documentation
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Jobs"],
    summary: "Get all job queues",
    description: "Returns a list of all job queues with their statistics",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "List of job queues",
        content: {
          "application/json": {
            schema: queuesResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.getQueues,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/{queueName}",
    tags: ["Jobs"],
    summary: "Get queue details",
    description:
      "Returns details about a specific job queue including sample jobs",
    security: [{ bearerAuth: [] }],
    request: {
      params: queueParamSchema,
    },
    responses: {
      200: {
        description: "Queue details",
        content: {
          "application/json": {
            schema: queueDetailsResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Queue not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.getQueueDetails,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/{queueName}/jobs/{status}",
    tags: ["Jobs"],
    summary: "Get jobs by status",
    description: "Returns jobs from a specific queue filtered by status",
    security: [{ bearerAuth: [] }],
    request: {
      params: jobStatusParamSchema,
      query: paginationQuerySchema,
    },
    responses: {
      200: {
        description: "Jobs by status",
        content: {
          "application/json": {
            schema: jobsResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Queue not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.getJobsByStatus,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/{queueName}/jobs/{jobId}/details",
    tags: ["Jobs"],
    summary: "Get job details",
    description: "Returns detailed information about a specific job",
    security: [{ bearerAuth: [] }],
    request: {
      params: jobParamSchema,
    },
    responses: {
      200: {
        description: "Job details",
        content: {
          "application/json": {
            schema: jobDetailsResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Job not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.getJobDetails,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/{queueName}/jobs/{jobId}/retry",
    tags: ["Jobs"],
    summary: "Retry job",
    description: "Retries a failed job",
    security: [{ bearerAuth: [] }],
    request: {
      params: jobParamSchema,
    },
    responses: {
      200: {
        description: "Job retried successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Job not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.retryJob,
);

router.openapi(
  createRoute({
    method: "delete",
    path: "/{queueName}/jobs/{jobId}",
    tags: ["Jobs"],
    summary: "Delete job",
    description: "Deletes a job from the queue",
    security: [{ bearerAuth: [] }],
    request: {
      params: jobParamSchema,
    },
    responses: {
      200: {
        description: "Job deleted successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Job not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.deleteJob,
);

// Add tenant-specific job management routes
router.openapi(
  createRoute({
    method: "get",
    path: "/tenant/{tenantId}",
    tags: ["Jobs"],
    summary: "Get tenant jobs",
    description: "Returns all jobs for a specific tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        tenantId: z.string().min(1, "Tenant ID is required"),
      }),
    },
    responses: {
      200: {
        description: "Tenant jobs",
        content: {
          "application/json": {
            schema: tenantJobsResponseSchema,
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
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Internal Server Error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  jobController.getTenantJobs,
);

export default router;
