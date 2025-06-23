import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger as honoLogger } from 'hono/logger';
import { env } from './src/config/env';
import router from './src/routes';
import { db } from './src/db';
import { seed } from './src/db/seed';
import { createClient } from 'redis';
import * as tenantService from './src/services/tenant.service';
import { serveStatic } from 'hono/bun';
import { logger } from './src/utils/observability';

const app = new Hono();

// Middleware
app.use('*', honoLogger());
app.use('*', cors({
  origin: env.CORS_ORIGIN,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['Content-Length'],
  maxAge: 600,
  credentials: true,
}));

// Mount routes
app.route('/', router);

// Initialize Redis client
const initRedis = async () => {
  try {
    const client = createClient({
      url: env.REDIS_URL,
    });
    
    client.on('error', (err) => logger.error('Redis Client Error', { error: err }));
    
    await client.connect();
    logger.info('Redis connected');
    
    // Set in global scope for use in other modules
    // @ts-ignore - Global type definition issue
    global.redisClient = client;
    
    return client;
  } catch (error) {
    logger.error('Failed to connect to Redis:', { error });
    return null;
  }
};

// Initialize default tenant if it doesn't exist
const initDefaultTenant = async () => {
  try {
    const defaultDomain = env.DEFAULT_TENANT_DOMAIN || 'localhost';
    
    const existingTenant = await tenantService.getTenantByDomain(defaultDomain);
    
    if (!existingTenant) {
      logger.info(`Creating default tenant with domain: ${defaultDomain}`);
      await tenantService.createTenant({
        name: 'Default Tenant',
        domain: defaultDomain,
        settings: JSON.stringify({
          theme: 'light',
          allowRegistration: true,
        }),
      });
    }
  } catch (error) {
    logger.error('Failed to initialize default tenant:', { error });
  }
};

// Mount the API app
const server = new Hono();
server.route('/', app);

// Serve notification center
server.get('/notification-center', serveStatic({ path: './public/notification-center.html' }));

// Export the server for use in start.ts
export default server;