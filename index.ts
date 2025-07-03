import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger as honoLogger } from 'hono/logger';
import { env } from './src/config/env';
import router from './src/routes';
import { db } from './src/db';
import { seed } from './src/db/seed';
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



// Mount the API app
const server = new Hono();
server.route('/', app);

// Serve notification center
server.get('/notification-center', serveStatic({ path: './public/notification-center.html' }));

// Export the server for use in start.ts
export default server;