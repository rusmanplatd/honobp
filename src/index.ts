import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { compress } from 'hono/compress';
import { etag } from 'hono/etag';
import { logger } from './utils/observability';
import { env } from './config/env';
import routes from './routes';
import { errorHandler } from './utils/errorHandler';
import { authMiddleware } from './middlewares/auth';
import { requestIdMiddleware } from './middlewares/requestId';
import { securityMiddleware } from './middlewares/security';
import { tracingMiddleware } from './middlewares/tracing';
import { metricsMiddleware } from './middlewares/metrics';
import { tenantMiddleware } from './middlewares/tenant';
import { rateLimitMiddleware } from './middlewares/rateLimit';
import { db } from './db';
import { swaggerUI } from './utils/swagger-ui';
import { swaggerDoc } from './utils/swagger';
import { runMigration } from './db/migrate';

// Create Hono app
const app = new Hono();

// Apply global middlewares
app.use('*', requestIdMiddleware);
app.use('*', securityMiddleware);
app.use('*', cors({
  origin: env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(','),
  allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Request-ID', 'X-Tenant'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  exposeHeaders: ['Content-Type', 'Content-Length', 'X-Request-ID'],
  maxAge: 600,
  credentials: true,
}));
app.use('*', secureHeaders());
app.use('*', compress());
app.use('*', etag());
app.use('*', tracingMiddleware);
app.use('*', metricsMiddleware);
app.use('*', tenantMiddleware);

// Apply rate limiting to all API routes
app.use('/api/*', rateLimitMiddleware({
  windowMs: parseInt(env.API_RATE_LIMIT_WINDOW_MS),
  max: parseInt(env.API_RATE_LIMIT_MAX),
  standardHeaders: true,
  blockDuration: parseInt(env.API_RATE_LIMIT_BLOCK_DURATION),
  blockThreshold: parseInt(env.API_RATE_LIMIT_BLOCK_THRESHOLD),
}));

// Apply authentication to protected routes
app.use('/api/*', authMiddleware);

// Mount API routes
app.route('/', routes);

// Serve Swagger UI
app.get('/docs', swaggerUI);
app.get('/docs/swagger.json', (c) => {
  return c.json(swaggerDoc);
});

// Error handling
app.onError(errorHandler);

// Start the server
export default {
  port: parseInt(env.PORT),
  fetch: app.fetch,
  async start() {
    try {
      // Run database migrations if enabled
      if (env.AUTO_RUN_MIGRATIONS === 'true') {
        logger.info('Running database migrations...');
        await runMigration();
      }
      
      // Initialize database connection
      await db.connect();
      
      // Log startup
      logger.info(`Server started on port ${env.PORT} (${env.NODE_ENV})`);
    } catch (error) {
      logger.error('Failed to start server', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      process.exit(1);
    }
  }
}; 