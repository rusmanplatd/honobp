import { db } from "../db";
import { projects, projectServices, services } from "../db/schema";
import { eq, and, desc, asc, inArray } from "drizzle-orm";
import { logger } from "../utils/observability";
import type { Project, NewProject, Service } from "../db/schema";
import { TenantFeatureService } from "./tenant-feature.service";

const tenantFeatureService = new TenantFeatureService();

export class ProjectService {
  /**
   * Get all projects for a tenant
   */
  async getProjects(
    tenantId: string,
    options: {
      status?: string;
      includeImages?: boolean;
      orderBy?: "name" | "priority" | "createdAt";
      orderDirection?: "asc" | "desc";
    } = {},
  ): Promise<Project[]> {
    try {
      let whereConditions = [eq(projects.tenantId, tenantId)];

      // Apply filters
      if (options.status) {
        whereConditions.push(eq(projects.status, options.status));
      }

      // Apply ordering
      const orderBy = options.orderBy || "priority";
      const orderDirection = options.orderDirection || "desc";

      const orderColumn = projects[orderBy];
      const orderFunc = orderDirection === "desc" ? desc : asc;

      let projectList = await db
        .select()
        .from(projects)
        .where(and(...whereConditions))
        .orderBy(orderFunc(orderColumn));

      // Check feature flag for image display
      if (options.includeImages !== undefined) {
        const showImages = await tenantFeatureService.isFeatureEnabled(
          tenantId,
          "projects.show_images",
          true, // default to true
        );

        if (!showImages || !options.includeImages) {
          projectList = projectList.map((project) => ({
            ...project,
            imageUrl: null,
            imageAlt: null,
          }));
        }
      }

      return projectList;
    } catch (error) {
      logger.error("Error getting projects", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Get project by ID
   */
  async getProjectById(
    id: string,
    includeImages = true,
  ): Promise<Project | null> {
    try {
      const result = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (result.length === 0) return null;

      let project = result[0];

      // Check feature flag for image display
      if (includeImages) {
        const showImages = await tenantFeatureService.isFeatureEnabled(
          project.tenantId!,
          "projects.show_images",
          true,
        );

        if (!showImages) {
          project = {
            ...project,
            imageUrl: null,
            imageAlt: null,
          };
        }
      }

      return project;
    } catch (error) {
      logger.error("Error getting project by ID", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
      });
      return null;
    }
  }

  /**
   * Create a new project
   */
  async createProject(
    tenantId: string,
    data: {
      name: string;
      description?: string;
      imageUrl?: string;
      imageAlt?: string;
      status?: string;
      priority?: number;
      startDate?: Date;
      endDate?: Date;
      tags?: string[];
      metadata?: Record<string, any>;
      serviceIds?: string[];
    },
  ): Promise<Project | null> {
    try {
      return await db.transaction(async (tx) => {
        // Create the project
        const [newProject] = await tx
          .insert(projects)
          .values({
            tenantId,
            name: data.name,
            description: data.description,
            imageUrl: data.imageUrl,
            imageAlt: data.imageAlt,
            status: data.status || "active",
            priority: data.priority || 0,
            startDate: data.startDate,
            endDate: data.endDate,
            tags: data.tags || [],
            metadata: data.metadata || {},
          })
          .returning();

        // Link services if provided
        if (data.serviceIds && data.serviceIds.length > 0) {
          await tx.insert(projectServices).values(
            data.serviceIds.map((serviceId) => ({
              projectId: newProject.id,
              serviceId,
            })),
          );
        }

        return newProject;
      });
    } catch (error) {
      logger.error("Error creating project", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        data,
      });
      return null;
    }
  }

  /**
   * Update a project
   */
  async updateProject(
    id: string,
    data: {
      name?: string;
      description?: string;
      imageUrl?: string;
      imageAlt?: string;
      status?: string;
      priority?: number;
      startDate?: Date;
      endDate?: Date;
      completedAt?: Date;
      tags?: string[];
      metadata?: Record<string, any>;
      serviceIds?: string[];
    },
  ): Promise<Project | null> {
    try {
      return await db.transaction(async (tx) => {
        // Update the project
        const result = await tx
          .update(projects)
          .set({
            ...data,
            updatedAt: new Date(),
          })
          .where(eq(projects.id, id))
          .returning();

        if (result.length === 0) return null;

        const updatedProject = result[0];

        // Update services if provided
        if (data.serviceIds !== undefined) {
          // Remove existing service links
          await tx
            .delete(projectServices)
            .where(eq(projectServices.projectId, id));

          // Add new service links
          if (data.serviceIds.length > 0) {
            await tx.insert(projectServices).values(
              data.serviceIds.map((serviceId) => ({
                projectId: id,
                serviceId,
              })),
            );
          }
        }

        return updatedProject;
      });
    } catch (error) {
      logger.error("Error updating project", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
        data,
      });
      return null;
    }
  }

  /**
   * Delete a project
   */
  async deleteProject(id: string): Promise<boolean> {
    try {
      const result = await db
        .delete(projects)
        .where(eq(projects.id, id))
        .returning();

      return result.length > 0;
    } catch (error) {
      logger.error("Error deleting project", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
      });
      return false;
    }
  }

  /**
   * Get services for a project
   */
  async getProjectServices(projectId: string): Promise<Service[]> {
    try {
      const result = await db
        .select({
          service: services,
        })
        .from(projectServices)
        .innerJoin(services, eq(projectServices.serviceId, services.id))
        .where(eq(projectServices.projectId, projectId))
        .orderBy(asc(services.order), asc(services.name));

      return result.map((r) => r.service);
    } catch (error) {
      logger.error("Error getting project services", {
        error: error instanceof Error ? error.message : "Unknown error",
        projectId,
      });
      return [];
    }
  }

  /**
   * Get projects with their services
   */
  async getProjectsWithServices(
    tenantId: string,
    options: {
      status?: string;
      includeImages?: boolean;
    } = {},
  ): Promise<Array<Project & { services: Service[] }>> {
    try {
      const projectList = await this.getProjects(tenantId, options);

      const projectsWithServices = await Promise.all(
        projectList.map(async (project) => {
          const projectServicesList = await this.getProjectServices(project.id);
          return {
            ...project,
            services: projectServicesList,
          };
        }),
      );

      return projectsWithServices;
    } catch (error) {
      logger.error("Error getting projects with services", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Toggle project image display feature flag
   */
  async toggleProjectImagesFeature(
    tenantId: string,
    enabled: boolean,
  ): Promise<boolean> {
    try {
      const result = await tenantFeatureService.setFeatureFlag(
        tenantId,
        "projects.show_images",
        enabled,
        {
          description:
            "Controls whether project images are displayed in the UI",
          updatedAt: new Date().toISOString(),
        },
      );

      return result !== null;
    } catch (error) {
      logger.error("Error toggling project images feature", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        enabled,
      });
      return false;
    }
  }

  /**
   * Check if project images feature is enabled
   */
  async isProjectImagesEnabled(tenantId: string): Promise<boolean> {
    try {
      return await tenantFeatureService.isFeatureEnabled(
        tenantId,
        "projects.show_images",
        true, // default to true
      );
    } catch (error) {
      logger.error("Error checking project images feature", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return true; // default to true on error
    }
  }
}
