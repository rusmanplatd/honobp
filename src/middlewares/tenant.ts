import type { Context, Next } from 'hono';
import * as tenantService from '../services/tenant.service';
import { getDefaultTenantDomain } from '../utils/tenantUtils';
import { logger } from '../utils/observability';
import { HTTPException } from 'hono/http-exception';
import { userBelongsToTenant } from '../utils/tenantUtils';

/**
 * Middleware to identify tenant from domain
 */
export const tenantMiddleware = async (c: Context, next: Next) => {
  try {
    const domain = c.req.header('host')?.split(':')[0] || '';
    
    // Check for exact domain match
    const tenant = await tenantService.getTenantByDomain(domain);
    
    if (tenant) {
      // Set tenant in context
      c.set('tenantId', tenant.id);
      c.set('tenant', tenant);
      logger.debug('Tenant identified by domain', { tenantId: tenant.id, domain });
    } else {
      // Check for tenant ID in subdomain
      const parts = domain.split('.');
      if (parts.length > 1) {
        const subdomain = parts[0];
        if (subdomain && subdomain !== 'www') {
          // Try to find tenant by subdomain
          const subdomainTenant = await tenantService.getTenantByDomain(subdomain);
          if (subdomainTenant) {
            c.set('tenantId', subdomainTenant.id);
            c.set('tenant', subdomainTenant);
            logger.debug('Tenant identified by subdomain', { tenantId: subdomainTenant.id, subdomain });
          }
        }
        
        // If no tenant found by subdomain, try with main domain
        if (!c.get('tenant') && parts.length >= 2) {
          const mainDomain = parts.slice(1).join('.');
          const defaultTenantDomain = getDefaultTenantDomain();
          
          if (mainDomain === defaultTenantDomain) {
            // This is the default tenant domain, try to find tenant by subdomain as name
            if (subdomain && subdomain !== 'www') {
              const tenantByName = await tenantService.getTenantByName(subdomain);
              if (tenantByName) {
                c.set('tenantId', tenantByName.id);
                c.set('tenant', tenantByName);
                logger.debug('Tenant identified by name in subdomain', { tenantId: tenantByName.id, name: subdomain });
              }
            }
          }
        }
      }
      
      // If still no tenant found, check for default tenant
      if (!c.get('tenant')) {
        const defaultDomain = getDefaultTenantDomain();
        if (defaultDomain) {
          const defaultTenant = await tenantService.getTenantByDomain(defaultDomain);
          if (defaultTenant) {
            c.set('tenantId', defaultTenant.id);
            c.set('tenant', defaultTenant);
            logger.debug('Using default tenant', { tenantId: defaultTenant.id, domain: defaultDomain });
          }
        }
      }
    }
    
    await next();
  } catch (error) {
    logger.error('Tenant middleware error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      host: c.req.header('host')
    });
    await next();
  }
};

/**
 * Middleware to require a tenant
 */
export const requireTenantMiddleware = async (c: Context, next: Next) => {
  const tenantId = c.get('tenantId');
  const tenant = c.get('tenant');
  
  if (!tenantId || !tenant) {
    logger.warn('Tenant required but not found', { path: c.req.path });
    throw new HTTPException(404, { message: 'Tenant not found' });
  }
  
  await next();
};

/**
 * Middleware to set tenant from request parameter
 */
export const setTenantFromParamMiddleware = async (c: Context, next: Next) => {
  try {
    const tenantId = c.req.param('tenantId');
    
    if (tenantId) {
      const tenant = await tenantService.getTenantById(parseInt(tenantId));
      
      if (tenant) {
        c.set('tenantId', tenant.id);
        c.set('tenant', tenant);
        logger.debug('Tenant set from parameter', { tenantId: tenant.id });
      } else {
        logger.warn('Tenant not found for ID from parameter', { tenantId });
      }
    }
    
    await next();
  } catch (error) {
    logger.error('Set tenant from param middleware error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('tenantId')
    });
    await next();
  }
};

/**
 * Middleware to set tenant from header
 */
export const setTenantFromHeaderMiddleware = async (c: Context, next: Next) => {
  try {
    const tenantId = c.req.header('X-Tenant-ID');
    
    if (tenantId) {
      const tenant = await tenantService.getTenantById(parseInt(tenantId));
      
      if (tenant) {
        c.set('tenantId', tenant.id);
        c.set('tenant', tenant);
        logger.debug('Tenant set from header', { tenantId: tenant.id });
      } else {
        logger.warn('Tenant not found for ID from header', { tenantId });
      }
    }
    
    await next();
  } catch (error) {
    logger.error('Set tenant from header middleware error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.header('X-Tenant-ID')
    });
    await next();
  }
};

/**
 * Middleware to check if tenant is active
 */
export const requireActiveTenantMiddleware = async (c: Context, next: Next) => {
  const tenant = c.get('tenant');
  
  if (!tenant) {
    logger.warn('Active tenant required but no tenant found', { path: c.req.path });
    throw new HTTPException(404, { message: 'Tenant not found' });
  }
  
  if (tenant.status !== 'active') {
    logger.warn('Inactive tenant access attempt', { tenantId: tenant.id, status: tenant.status });
    throw new HTTPException(403, { message: `Tenant is not active (status: ${tenant.status})` });
  }
  
  await next();
};

/**
 * Middleware to check if user has access to the tenant
 */
export const requireTenantAccessMiddleware = async (c: Context, next: Next) => {
  const user = c.get('user');
  const tenantId = c.get('tenantId');
  
  if (!user) {
    throw new HTTPException(401, { message: 'Authentication required' });
  }
  
  if (!tenantId) {
    throw new HTTPException(404, { message: 'Tenant not found' });
  }
  
  // Check if user has access to this tenant
  if (!user.tenantIds.includes(tenantId)) {
    logger.warn('User attempted to access unauthorized tenant', { 
      userId: user.id, 
      tenantId,
      userTenants: user.tenantIds
    });
    throw new HTTPException(403, { message: 'You do not have access to this tenant' });
  }
  
  await next();
};

/**
 * Middleware to track tenant usage
 */
export const trackTenantUsageMiddleware = async (c: Context, next: Next) => {
  const tenantId = c.get('tenantId');
  
  if (tenantId) {
    try {
      // Note: incrementUsageCount function might need to be added to tenant.service.ts
      if (typeof tenantService.incrementUsageCount === 'function') {
        await tenantService.incrementUsageCount(tenantId);
      }
    } catch (error) {
      logger.error('Error tracking tenant usage', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
    }
  }
  
  await next();
}; 