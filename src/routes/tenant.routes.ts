import { OpenAPIHono } from '@hono/zod-openapi';
import { authenticate as authMiddleware, hasPermission as permissionMiddleware } from '../middlewares/auth';
import { requireActiveTenantMiddleware, trackTenantUsageMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Create tenant routes instance
const tenantRoutes = new OpenAPIHono();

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
app.use('/', permissionMiddleware('tenant:list'));
app.get('/', async (c) => {
  return c.json({ message: 'Get all tenants - Not yet implemented' });
});

// Get tenant by ID
app.use('/:tenantId', requireActiveTenantMiddleware);
app.get('/:tenantId', async (c) => {
  return c.json({ message: `Get tenant ${c.req.param('tenantId')} - Not yet implemented` });
});

// Add user to tenant
app.use('/:tenantId/users', permissionMiddleware('tenant:manage-users'));
app.post('/:tenantId/users', async (c) => {
  return c.json({ message: `Add user to tenant ${c.req.param('tenantId')} - Not yet implemented` });
});

// Remove user from tenant
app.use('/:tenantId/users/:userId', permissionMiddleware('tenant:manage-users'));
app.delete('/:tenantId/users/:userId', async (c) => {
  return c.json({ 
    message: `Remove user ${c.req.param('userId')} from tenant ${c.req.param('tenantId')} - Not yet implemented` 
  });
});

// Set user's primary tenant
app.use('/:tenantId/users/:userId/primary', permissionMiddleware('tenant:manage-users'));
app.put('/:tenantId/users/:userId/primary', async (c) => {
  return c.json({ 
    message: `Set tenant ${c.req.param('tenantId')} as primary for user ${c.req.param('userId')} - Not yet implemented` 
  });
});

export default app; 