import type { Context } from "hono";
import { ProjectService } from "../services/project.service";
import { logger } from "../utils/observability/logger";
import { validateRequestAndThrow } from "../utils/validator";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
} from "../utils/responseUtils";
import {
  projectSchema,
  updateProjectSchema,
  createProjectSchema,
  projectIdParamSchema,
  projectResponseSchema,
  projectsResponseSchema,
  featureStatusResponseSchema,
  serviceSchema,
  servicesResponseSchema,
  errorResponseSchema,
} from "../schemas/project.schema";
import { z } from "zod";

const projectService = new ProjectService();

/**
 * Get all projects for a tenant
 */
export async function getProjects(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const status = c.req.query("status");
    const includeImages = c.req.query("includeImages") === "true";
    const withServices = c.req.query("withServices") === "true";
    const orderBy = c.req.query("orderBy") as
      | "name"
      | "priority"
      | "createdAt"
      | undefined;
    const orderDirection = c.req.query("orderDirection") as
      | "asc"
      | "desc"
      | undefined;

    let projects;
    if (withServices) {
      projects = await projectService.getProjectsWithServices(tenantId, {
        status,
        includeImages,
      });
    } else {
      projects = await projectService.getProjects(tenantId, {
        status,
        includeImages,
        orderBy,
        orderDirection,
      });
    }

    return successResponse(c, projects);
  } catch (error) {
    return handleControllerError(c, error, "projects");
  }
}

/**
 * Get project by ID
 */
export async function getProjectById(c: Context) {
  try {
    const id = c.req.param("id");
    const includeImages = c.req.query("includeImages") !== "false";

    const project = await projectService.getProjectById(id, includeImages);

    if (!project) {
      return notFoundResponse(c, "Project not found");
    }

    return successResponse(c, project);
  } catch (error) {
    return handleControllerError(c, error, "project");
  }
}

/**
 * Create a new project
 */
export async function createProject(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const data = await validateRequestAndThrow(c, projectSchema);

    const projectData = {
      ...data,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      endDate: data.endDate ? new Date(data.endDate) : undefined,
    };

    const project = await projectService.createProject(tenantId, projectData);

    if (!project) {
      return errorResponse(c, "Failed to create project", 500);
    }

    return createdResponse(c, project);
  } catch (error) {
    return handleControllerError(c, error, "project creation");
  }
}

/**
 * Update a project
 */
export async function updateProject(c: Context) {
  try {
    const id = c.req.param("id");

    const data = await validateRequestAndThrow(c, updateProjectSchema);

    const projectData = {
      ...data,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      endDate: data.endDate ? new Date(data.endDate) : undefined,
    };

    const project = await projectService.updateProject(id, projectData);

    if (!project) {
      return notFoundResponse(c, "Project not found");
    }

    return successResponse(c, project);
  } catch (error) {
    return handleControllerError(c, error, "project update");
  }
}

/**
 * Delete a project
 */
export async function deleteProject(c: Context) {
  try {
    const id = c.req.param("id");

    const success = await projectService.deleteProject(id);

    if (!success) {
      return notFoundResponse(c, "Project not found");
    }

    return successResponse(c, {
      message: "Project deleted successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "project deletion");
  }
}

/**
 * Get services for a project
 */
export async function getProjectServices(c: Context) {
  try {
    const projectId = c.req.param("id");

    const services = await projectService.getProjectServices(projectId);

    return successResponse(c, services);
  } catch (error) {
    return handleControllerError(c, error, "project services");
  }
}

/**
 * Toggle project images feature flag
 */
export async function toggleProjectImagesFeature(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const { enabled } = await validateRequestAndThrow(
      c,
      z.object({
        enabled: z.boolean(),
      }),
    );

    const success = await projectService.toggleProjectImagesFeature(
      tenantId,
      enabled,
    );

    if (!success) {
      return errorResponse(c, "Failed to update feature flag", 500);
    }

    return successResponse(c, {
      message: `Project images feature ${enabled ? "enabled" : "disabled"} successfully`,
      enabled,
    });
  } catch (error) {
    return handleControllerError(c, error, "toggle project images feature");
  }
}

/**
 * Check project images feature status
 */
export async function getProjectImagesFeatureStatus(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const enabled = await projectService.isProjectImagesEnabled(tenantId);

    return successResponse(c, { enabled });
  } catch (error) {
    return handleControllerError(c, error, "project images feature status");
  }
}
