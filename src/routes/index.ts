import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serveStatic } from 'hono/bun';
import { logger } from '../utils/observability';
import { env } from '../config/env';
import { errorHandler } from '../utils/errorHandler';
import { tenantMiddleware } from '../middlewares/tenant';
import { securityMiddleware } from '../middlewares/security';
import { requestIdMiddleware } from '../middlewares/requestId';
import { swaggerUI } from '../utils/swagger-ui';
import metricsMiddleware from '../middlewares/metrics';
import tracingMiddleware from '../middlewares/tracing';

// Routes
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import roleRoutes from './role.routes';
import permissionRoutes from './permission.routes';
import permissionGroupRoutes from './permission-group.routes';
import permissionPolicyRoutes from './permission-policy.routes';
import conditionalPermissionRoutes from './conditional-permission.routes';
import healthRoutes from './health.routes';
import tenantRoutes from './tenant.routes';
import tenantRoleTemplateRoutes from './tenant-role-template.routes';
import mfaRoutes from './mfa.routes';
import webauthnRoutes from './webauthn.routes';
import ssoRoutes from './sso.routes';
import metricsRoutes from './metrics.routes';
import observabilityRoutes from './observability.routes';
import profileRoutes from './profile.routes';
import passwordRoutes from './password.routes';
import emailVerificationRoutes from './email-verification.routes';
import notificationRoutes from './notification.routes';
import userPreferencesRoutes from './user-preferences.routes';
import tenantFeatureRoutes from './tenant-feature.routes';
import cacheRoutes from './cache.routes';
import webPushRoutes from './web-push.routes';
import jobRoutes from './job.routes';
import fileRoutes from './file.routes';
import systemMetricsRoutes from './system-metrics.routes';
import { devopsRoutes } from './devops.routes';
import serviceRoutes from './service.routes';
import projectRoutes from './project.routes';

// Create the app
const app = new Hono();

// Apply global middlewares
app.use('*', requestIdMiddleware);

// Apply observability middlewares
app.use('*', tracingMiddleware);
app.use('*', metricsMiddleware);

// Configure CORS
const corsOrigins = env.CORS_ORIGIN === '*' 
  ? '*' 
  : env.CORS_ORIGIN.split(',').map(origin => origin.trim());

app.use('*', cors({
  origin: corsOrigins,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Tenant-ID'],
  exposeHeaders: ['X-Request-ID'],
  maxAge: 86400, // 24 hours
  credentials: true,
}));

// Apply security middlewares
for (const middleware of securityMiddleware) {
  app.use('*', middleware);
}

// Apply tenant middleware (if multi-tenancy is enabled)
if (env.MULTI_TENANCY_ENABLED) {
  app.use('*', tenantMiddleware);
}

// Serve static files
app.get('/docs/*', serveStatic({ root: './public' }));

// Serve Swagger UI
app.get('/docs', (c) => c.redirect('/docs/index.html'));
app.get('/docs/index.html', (c) => c.html(swaggerUI('/docs/openapi.json')));

// Mount API routes
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/roles', roleRoutes);
app.route('/api/permissions', permissionRoutes);
app.route('/api/permission-groups', permissionGroupRoutes);
app.route('/api/permission-policies', permissionPolicyRoutes);
app.route('/api/conditional-permissions', conditionalPermissionRoutes);
app.route('/api/health', healthRoutes);
app.route('/api/tenants', tenantRoutes);
app.route('/api/tenant-role-templates', tenantRoleTemplateRoutes);
app.route('/api/mfa', mfaRoutes);
app.route('/api/sso', ssoRoutes);
app.route('/api/profile', profileRoutes);
app.route('/api/metrics', metricsRoutes);
app.route('/api/webauthn', webauthnRoutes);
app.route('/api/observability', observabilityRoutes);
app.route('/api/password', passwordRoutes);
app.route('/api/email-verification', emailVerificationRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/preferences', userPreferencesRoutes);
app.route('/api/tenant-features', tenantFeatureRoutes);
app.route('/api/cache', cacheRoutes);
app.route('/api/web-push', webPushRoutes);
app.route('/api/jobs', jobRoutes);
app.route('/api/files', fileRoutes);
app.route('/api/system-metrics', systemMetricsRoutes);
app.route('/api/devops', devopsRoutes);
app.route('/api/services', serviceRoutes);
app.route('/api/projects', projectRoutes);

// Serve WebAuthn demo page
app.get('/webauthn-demo', serveStatic({ path: './public/webauthn-demo.html' }));

// Serve Web Push demo page
app.get('/web-push-demo', serveStatic({ path: './public/web-push-demo.html' }));

// Serve File Upload demo page
app.get('/file-upload-demo', serveStatic({ path: './public/file-upload-demo.html' }));

// Serve Jobs Dashboard
app.get('/jobs-dashboard', serveStatic({ path: './public/jobs-dashboard.html' }));

// Serve Notification Center
app.get('/notification-center', serveStatic({ path: './public/notification-center.html' }));

// Serve DevOps Dashboard
app.get('/devops-dashboard', serveStatic({ path: './public/devops-dashboard.html' }));

// Root route
app.get('/', (c) => {
  return c.json({
    name: env.APP_NAME,
    version: '1.0.0',
    environment: env.NODE_ENV,
    status: 'running',
  });
});

// Simple health check route
app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Error handler
app.onError(errorHandler);

export default app; 