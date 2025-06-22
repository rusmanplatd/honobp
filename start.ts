import { logger } from './src/utils/observability';
import { env } from './src/config/env';
import { createClient } from 'redis';
import { TenantService } from './src/services/tenant.service';
import { runMigrations } from './src/db';
import { webSocketManager } from './src/utils/websocket';
import { jobScheduler } from './src/jobs/scheduler';
import { verifyToken } from './src/utils/jwt';
import type { WebSocketData } from './src/utils/websocket';
import app from './src/routes';
import { queueManager } from './src/utils/queue';
import { initializeAllJobs } from './src/jobs/initialize-jobs';

// Configure the server
const port = parseInt(env.PORT || '3000', 10);

// Log startup information
logger.info('Starting server with configuration', {
  environment: env.NODE_ENV,
  metricsEnabled: env.METRICS_ENABLED,
  tracingEnabled: env.TRACING_ENABLED,
  healthCheckEnabled: env.HEALTH_CHECK_ENABLED,
});

// Handle shutdown gracefully
const shutdown = async () => {
  logger.info('Shutting down server...');
  
  try {
    // Stop job scheduler
    jobScheduler.stop();
    logger.info('Job scheduler stopped');
    
    // Stop queue manager
    await queueManager.stopAll();
    logger.info('Queue manager stopped');
    
    // Close Redis connection if exists
    if (global.redisClient) {
      await global.redisClient.quit();
      logger.info('Redis connection closed');
    }

    // Clean up WebSocket connections
    webSocketManager.cleanup();
    logger.info('WebSocket connections closed');

    logger.info('Server shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
};

async function startServer() {
  try {
    // Run migrations if needed
    if (env.AUTO_RUN_MIGRATIONS === 'true') {
      await runMigrations();
    }
    
    // Initialize Redis if configured
    if (env.REDIS_URL) {
      await initRedis();
    }
    
    // Initialize default tenant if needed
    await initDefaultTenant();
    
    // Initialize all jobs and queues
    initializeAllJobs();

    // Create Bun server with WebSocket support
    const server = Bun.serve({
      port,
      fetch: (req) => app.fetch(req),
      websocket: {
        message(ws, message) {
          webSocketManager.handleMessage(ws, message);
        },
        close(ws) {
          webSocketManager.handleDisconnection(ws);
        },
        drain(ws) {
          webSocketManager.handleDrain(ws);
        },
        open(ws) {
          webSocketManager.handleConnection(ws);
        },
        async upgrade(req) {
          const url = new URL(req.url);
          const token = url.searchParams.get('token');
          
          if (!token) {
            return { status: 401, statusText: 'Unauthorized: Missing token' };
          }
          
          try {
            await verifyToken(token);
            return { 
              data: { token } as Partial<WebSocketData>
            };
          } catch (error) {
            return { status: 401, statusText: 'Unauthorized: Invalid token' };
          }
        },
      },
      development: env.NODE_ENV === 'development',
    });
    
    logger.info(`Server running at http://localhost:${port}`);
    logger.info(`API documentation available at /docs`);
    logger.info(`Environment: ${env.NODE_ENV}`);
    logger.info('WebSocket server initialized');
  } catch (error) {
    logger.error('Failed to start server', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
}

// Initialize Redis client
async function initRedis() {
  try {
    const client = createClient({
      url: env.REDIS_URL,
    });
    
    client.on('error', (err) => {
      logger.error('Redis client error', {
        error: err.message,
        stack: err.stack
      });
    });
    
    await client.connect();
    logger.info('Redis connected');
    // @ts-ignore - Global type definition issue
    global.redisClient = client;
    
    return client;
  } catch (error) {
    logger.error('Failed to connect to Redis', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return null;
  }
}

// Initialize default tenant
async function initDefaultTenant() {
  try {
    const tenantService = new TenantService();
    const defaultDomain = 'localhost';
    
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
    logger.error('Failed to initialize default tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
  }
}

// Start the server if not in test mode
if (env.NODE_ENV !== 'test') {
  startServer();
}

// Handle termination signals
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('uncaughtException', (error) => {
  logger.fatal('Uncaught exception', { 
    error: error.message,
    stack: error.stack 
  });
  shutdown();
});
process.on('unhandledRejection', (reason) => {
  logger.fatal('Unhandled rejection', { 
    reason: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined
  });
}); 