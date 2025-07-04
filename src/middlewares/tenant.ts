import type { Context, Next } from "hono";
import * as tenantService from "../services/tenant.service";
import { getDefaultTenantDomain } from "../utils/tenantUtils";
import { logger } from "../utils/observability";
import { HTTPException } from "hono/http-exception";
import { isValidUlid } from "../utils/ulid";

/**
 * Middleware to identify tenant from domain
 */
export const tenantMiddleware = () => async (c: Context, next: Next) => {
  try {
    const domain = c.req.header("host")?.split(":")[0] || "";

    // Check for exact domain match
    const tenant = await tenantService.getTenantByDomain(domain);

    if (tenant) {
      // Set tenant in context
      c.set("tenantId", tenant.id);
      c.set("tenant", tenant);
      logger.debug("Tenant identified by domain", {
        tenantId: tenant.id,
        domain,
      });
    } else {
      // Check for tenant ID in subdomain
      const subdomainMatch = domain.match(/^([^.]+)\.(.+)$/);
      if (subdomainMatch) {
        const subdomain = subdomainMatch[1];

        // Check if the subdomain is a valid ULID
        if (subdomain && isValidUlid(subdomain)) {
          const tenantById = await tenantService.getTenantById(subdomain);
          if (tenantById) {
            c.set("tenantId", tenantById.id);
            c.set("tenant", tenantById);
            logger.debug("Tenant identified by ID in subdomain", {
              tenantId: tenantById.id,
              subdomain,
            });
          } else {
            // Use default tenant
            await setDefaultTenant(c);
          }
        } else if (subdomain) {
          // Check if subdomain matches tenant name
          const tenantByName = await tenantService.getTenantByName(subdomain);
          if (tenantByName) {
            c.set("tenantId", tenantByName.id);
            c.set("tenant", tenantByName);
            logger.debug("Tenant identified by name in subdomain", {
              tenantId: tenantByName.id,
              subdomain,
            });
          } else {
            // Use default tenant
            await setDefaultTenant(c);
          }
        } else {
          // Use default tenant
          await setDefaultTenant(c);
        }
      } else {
        // Use default tenant
        await setDefaultTenant(c);
      }
    }

    // If we have a tenant ID in context, increment usage count
    const tenantId = c.get("tenantId");
    if (tenantId) {
      await tenantService.incrementUsageCount(tenantId);
    }

    await next();
  } catch (error) {
    logger.error("Error in tenant middleware", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: "Error identifying tenant" });
  }
};

/**
 * Set default tenant in context
 */
async function setDefaultTenant(c: Context): Promise<void> {
  const defaultDomain = getDefaultTenantDomain();
  const defaultTenant = await tenantService.getTenantByDomain(defaultDomain);

  if (defaultTenant) {
    c.set("tenantId", defaultTenant.id);
    c.set("tenant", defaultTenant);
    logger.debug("Using default tenant", {
      tenantId: defaultTenant.id,
      domain: defaultDomain,
    });
  } else {
    logger.error("Default tenant not found", { domain: defaultDomain });
  }
}

/**
 * Middleware to require tenant access
 */
export const requireTenantAccessMiddleware =
  () => async (c: Context, next: Next) => {
    try {
      const user = c.get("user");
      const tenantId = c.get("tenantId");

      if (!user) {
        throw new HTTPException(401, { message: "Authentication required" });
      }

      if (!tenantId) {
        throw new HTTPException(400, { message: "Tenant context required" });
      }

      // Check if user has access to tenant
      // Check if user's tenantIds array includes this tenant
      const hasAccess =
        user.tenantIds &&
        Array.isArray(user.tenantIds) &&
        user.tenantIds.includes(tenantId);

      if (!hasAccess) {
        throw new HTTPException(403, {
          message: "Access to this tenant denied",
        });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error checking tenant access", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new HTTPException(500, { message: "Error checking tenant access" });
    }
  };

/**
 * Middleware to require active tenant
 */
export const requireActiveTenantMiddleware =
  () => async (c: Context, next: Next) => {
    try {
      const tenant = c.get("tenant");

      if (!tenant) {
        throw new HTTPException(400, { message: "Tenant context required" });
      }

      if (tenant.status !== "active") {
        throw new HTTPException(403, { message: "Tenant is not active" });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error checking tenant status", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new HTTPException(500, { message: "Error checking tenant status" });
    }
  };

/**
 * Middleware to track tenant usage
 */
export const trackTenantUsageMiddleware =
  () => async (c: Context, next: Next) => {
    try {
      await next();

      // After the request is processed, increment usage count
      const tenantId = c.get("tenantId");
      if (tenantId) {
        await tenantService.incrementUsageCount(tenantId);
      }
    } catch (error) {
      // Let the error propagate but still log it
      logger.error("Error tracking tenant usage", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  };
