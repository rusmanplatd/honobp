import { db } from "../db";
import { services } from "../db/schema";
import { eq, and, desc, asc } from "drizzle-orm";
import { logger } from "../utils/observability";
import type { Service, NewService } from "../db/schema";

export class ServiceService {
  /**
   * Get all services for a tenant
   */
  async getServices(
    tenantId: string,
    options: {
      category?: string;
      status?: string;
      orderBy?: "name" | "order" | "createdAt";
      orderDirection?: "asc" | "desc";
    } = {},
  ): Promise<Service[]> {
    try {
      let whereConditions = [eq(services.tenantId, tenantId)];

      // Apply filters
      if (options.category) {
        whereConditions.push(eq(services.category, options.category));
      }

      if (options.status) {
        whereConditions.push(eq(services.status, options.status));
      }

      // Apply ordering
      const orderBy = options.orderBy || "order";
      const orderDirection = options.orderDirection || "asc";

      const orderColumn = services[orderBy];
      const orderFunc = orderDirection === "desc" ? desc : asc;

      return await db
        .select()
        .from(services)
        .where(and(...whereConditions))
        .orderBy(orderFunc(orderColumn));
    } catch (error) {
      logger.error("Error getting services", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Get service by ID
   */
  async getServiceById(id: string): Promise<Service | null> {
    try {
      const result = await db
        .select()
        .from(services)
        .where(eq(services.id, id))
        .limit(1);

      return result[0] || null;
    } catch (error) {
      logger.error("Error getting service by ID", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
      });
      return null;
    }
  }

  /**
   * Create a new service
   */
  async createService(
    tenantId: string,
    data: {
      name: string;
      description?: string;
      category: string;
      icon?: string;
      color?: string;
      status?: string;
      metadata?: Record<string, unknown>;
      order?: number;
    },
  ): Promise<Service | null> {
    try {
      const [newService] = await db
        .insert(services)
        .values({
          tenantId,
          name: data.name,
          description: data.description,
          category: data.category,
          icon: data.icon,
          color: data.color,
          status: data.status || "active",
          metadata: data.metadata || {},
          order: data.order || 0,
        })
        .returning();

      return newService || null;
    } catch (error) {
      logger.error("Error creating service", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        data,
      });
      return null;
    }
  }

  /**
   * Update a service
   */
  async updateService(
    id: string,
    data: {
      name?: string;
      description?: string;
      category?: string;
      icon?: string;
      color?: string;
      status?: string;
      metadata?: Record<string, unknown>;
      order?: number;
    },
  ): Promise<Service | null> {
    try {
      const result = await db
        .update(services)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(services.id, id))
        .returning();

      return result[0] || null;
    } catch (error) {
      logger.error("Error updating service", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
        data,
      });
      return null;
    }
  }

  /**
   * Delete a service
   */
  async deleteService(id: string): Promise<boolean> {
    try {
      const result = await db
        .delete(services)
        .where(eq(services.id, id))
        .returning();

      return result.length > 0;
    } catch (error) {
      logger.error("Error deleting service", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
      });
      return false;
    }
  }

  /**
   * Get services by category
   */
  async getServicesByCategory(
    tenantId: string,
    category: string,
  ): Promise<Service[]> {
    try {
      return await db
        .select()
        .from(services)
        .where(
          and(eq(services.tenantId, tenantId), eq(services.category, category)),
        )
        .orderBy(asc(services.order), asc(services.name));
    } catch (error) {
      logger.error("Error getting services by category", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        category,
      });
      return [];
    }
  }

  /**
   * Get all service categories for a tenant
   */
  async getServiceCategories(tenantId: string): Promise<string[]> {
    try {
      const result = await db
        .selectDistinct({ category: services.category })
        .from(services)
        .where(eq(services.tenantId, tenantId));

      return result.map((r) => r.category);
    } catch (error) {
      logger.error("Error getting service categories", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Seed default services for a tenant
   */
  async seedDefaultServices(tenantId: string): Promise<void> {
    try {
      const defaultServices = [
        {
          name: "Linux Server Management",
          description:
            "Complete Linux server setup, configuration, and maintenance services",
          category: "infrastructure",
          icon: "server",
          color: "#2563eb",
          order: 1,
          metadata: {
            technologies: ["Linux", "Ubuntu", "CentOS", "RHEL", "Debian"],
            features: [
              "Server Setup",
              "Security Hardening",
              "Monitoring",
              "Backup Solutions",
            ],
          },
        },
        {
          name: "Open Source Application Management",
          description:
            "Installation, configuration, and management of open source applications",
          category: "applications",
          icon: "code",
          color: "#059669",
          order: 2,
          metadata: {
            technologies: [
              "Docker",
              "Kubernetes",
              "GitLab",
              "Jenkins",
              "Nginx",
            ],
            features: [
              "Application Deployment",
              "CI/CD Setup",
              "Container Management",
              "Load Balancing",
            ],
          },
        },
        {
          name: "Laravel Development",
          description:
            "Full-stack Laravel application development and maintenance",
          category: "development",
          icon: "code-bracket",
          color: "#dc2626",
          order: 3,
          metadata: {
            technologies: ["Laravel", "PHP", "MySQL", "Redis", "Vue.js"],
            features: [
              "Custom Development",
              "API Development",
              "Database Design",
              "Performance Optimization",
            ],
          },
        },
        {
          name: "Node.js/Deno/Bun Development",
          description: "Modern JavaScript runtime development services",
          category: "development",
          icon: "code-bracket-square",
          color: "#16a34a",
          order: 4,
          metadata: {
            technologies: [
              "Node.js",
              "Deno",
              "Bun",
              "TypeScript",
              "Express",
              "Fastify",
            ],
            features: [
              "REST APIs",
              "GraphQL",
              "Real-time Applications",
              "Microservices",
            ],
          },
        },
        {
          name: "Go (Golang) Development",
          description: "High-performance Go application development",
          category: "development",
          icon: "bolt",
          color: "#0891b2",
          order: 5,
          metadata: {
            technologies: ["Go", "Gin", "Echo", "gRPC", "PostgreSQL"],
            features: [
              "High Performance APIs",
              "Concurrent Systems",
              "Cloud Native Apps",
              "CLI Tools",
            ],
          },
        },
      ];

      for (const service of defaultServices) {
        await this.createService(tenantId, service);
      }

      logger.info("Default services seeded successfully", { tenantId });
    } catch (error) {
      logger.error("Error seeding default services", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
    }
  }
}
