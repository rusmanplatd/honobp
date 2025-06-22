import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { env } from './src/config/env';
import router from './src/routes';
import { db } from './src/db';
import { seed } from './src/db/seed';
import { createClient } from 'redis';
import { TenantService } from './src/services/tenant.service';

const app = new Hono();

// Middleware
app.use('*', logger());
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
      password: env.REDIS_TOKEN || undefined,
    });
    
    client.on('error', (err) => console.error('Redis Client Error', err));
    
    await client.connect();
    console.log('Redis connected');
    
    // Set in global scope for use in other modules
    global.redisClient = client;
    
    return client;
  } catch (error) {
    console.error('Failed to connect to Redis:', error);
    return null;
  }
};

// Initialize default tenant if it doesn't exist
const initDefaultTenant = async () => {
  try {
    const tenantService = new TenantService();
    const defaultDomain = env.DEFAULT_TENANT_DOMAIN || 'localhost';
    
    const existingTenant = await tenantService.getTenantByDomain(defaultDomain);
    
    if (!existingTenant) {
      console.log(`Creating default tenant with domain: ${defaultDomain}`);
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
    console.error('Failed to initialize default tenant:', error);
  }
};

// Start server
const port = parseInt(env.PORT, 10) || 3000;

const startServer = async () => {
  try {
    // Connect to Redis
    await initRedis();
    
    // Initialize default tenant
    await initDefaultTenant();
    
    // Start server
    serve({
      fetch: app.fetch,
      port,
    });
    
    console.log(`Server is running on port ${port}`);
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Check if this is the main module
if (require.main === module) {
  startServer();
}

// Export for testing
export default app;