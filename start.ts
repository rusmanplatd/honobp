import { logger } from './src/utils/observability';
import { env } from './src/config/env';
import { createClient } from 'redis';
import * as tenantService from './src/services/tenant.service';
import { runMigrations } from './src/db';
import { webSocketManager } from './src/utils/websocket';
import { jobScheduler } from './src/jobs/scheduler';
import { verifyToken } from './src/utils/jwt';
import type { WebSocketData } from './src/utils/websocket';
import server from './src/index';
import { queueManager } from './src/utils/queue';
import { initializeAllJobs } from './src/jobs/initialize-jobs';

// Configure the server
const port = env.PORT;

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
    if (env.AUTO_RUN_MIGRATIONS) {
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

    // Try to start server with the configured port
    let serverPort = port;
    let maxPortAttempts = 10;
    let serverStarted = false;
    let bunServer;

    for (let attempt = 0; attempt < maxPortAttempts; attempt++) {
      try {
        // Create Bun server with WebSocket support
        bunServer = Bun.serve({
          port: serverPort,
          fetch: async (req) => {
            const url = new URL(req.url);
            
            // Try to serve static files from public directory
            if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
              const filePath = `./public${url.pathname}`;
              const file = Bun.file(filePath);
              
              if (await file.exists()) {
                return new Response(file);
              }
              
              // If the path doesn't end with a file extension, try adding .html
              if (!url.pathname.includes('.')) {
                const htmlFilePath = `./public${url.pathname}.html`;
                const htmlFile = Bun.file(htmlFilePath);
                
                if (await htmlFile.exists()) {
                  return new Response(htmlFile);
                }
                
                // Try index.html in the directory
                if (url.pathname.endsWith('/') || url.pathname === '') {
                  const indexFilePath = `./public${url.pathname}index.html`;
                  const indexFile = Bun.file(indexFilePath);
                  
                  if (await indexFile.exists()) {
                    return new Response(indexFile);
                  }
                }
              }
            }
            
            // Fall back to the Hono app for API routes and other handling
            return server.fetch(req);
          },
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
          },
          development: env.NODE_ENV === 'development',
        });
        
        serverStarted = true;
        break;
      } catch (error) {
        if (attempt < maxPortAttempts - 1) {
          // Try the next port
          serverPort++;
          logger.warn(`Port ${serverPort - 1} is in use, trying port ${serverPort}`);
        } else {
          throw new Error(`Failed to start server after trying ${maxPortAttempts} different ports`);
        }
      }
    }

    if (serverStarted) {
      logger.info(`Server running at http://localhost:${serverPort}`);
      logger.info(`API documentation available at /docs`);
      logger.info(`Environment: ${env.NODE_ENV}`);
      logger.info('WebSocket server initialized');
    }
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
    
    // Set max listeners to prevent warnings
    client.setMaxListeners(20);
    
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