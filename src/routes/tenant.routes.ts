import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantRoutes } from '../controllers/tenant.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { requireActiveTenantMiddleware, trackTenantUsageMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Apply permission middleware to specific routes
app.use('/', permissionMiddleware('manage-tenants'));

// Apply active tenant middleware to specific endpoints
app.use('/:id/settings', requireActiveTenantMiddleware);
app.use('/:id/metadata', requireActiveTenantMiddleware);
app.use('/:id/branding', requireActiveTenantMiddleware);

// Apply usage tracking to all tenant routes
app.use('/*', trackTenantUsageMiddleware);

// Get all tenants
app.use('/tenants', permissionMiddleware('tenant:list'));
app.route('/tenants', tenantRoutes);

// Get tenant by ID
app.use('/tenants/:tenantId', requireActiveTenantMiddleware);
app.route('/tenants/:tenantId', tenantRoutes);

// Add user to tenant
app.use('/tenants/:tenantId/users', permissionMiddleware('tenant:manage-users'));
app.post('/tenants/:tenantId/users', async (c) => {
  // Forward to the tenant controller
  return tenantRoutes.fetch(c.req.raw, {
    method: 'POST',
    path: `/tenants/${c.req.param('tenantId')}/users`,
  });
});

// Remove user from tenant
app.use('/tenants/:tenantId/users/:userId', permissionMiddleware('tenant:manage-users'));
app.delete('/tenants/:tenantId/users/:userId', async (c) => {
  // Forward to the tenant controller
  return tenantRoutes.fetch(c.req.raw, {
    method: 'DELETE',
    path: `/tenants/${c.req.param('tenantId')}/users/${c.req.param('userId')}`,
  });
});

// Set user's primary tenant
app.use('/tenants/:tenantId/users/:userId/primary', permissionMiddleware('tenant:manage-users'));
app.put('/tenants/:tenantId/users/:userId/primary', async (c) => {
  // Forward to the tenant controller
  return tenantRoutes.fetch(c.req.raw, {
    method: 'PUT',
    path: `/tenants/${c.req.param('tenantId')}/users/${c.req.param('userId')}/primary`,
  });
});

export default app; 