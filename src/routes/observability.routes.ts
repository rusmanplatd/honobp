import { OpenAPIHono } from '@hono/zod-openapi';
import { authenticate as authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

// Create OpenAPI app
const app = new OpenAPIHono();

// Apply auth middleware to all routes
app.use('*', authMiddleware);

// Apply permission middleware
app.use('/status', permissionMiddleware('observability:read'));
app.use('/traces', permissionMiddleware('traces:read'));
app.use('/metrics', permissionMiddleware('metrics:read'));
app.use('/rate-limits/*', permissionMiddleware('rate-limits:read'));

// Define routes
const observabilityRoutes = new OpenAPIHono()
  .get('/status', async (c) => {
    return c.json({
      success: true,
      data: {
        metrics: {
          enabled: true,
          port: 9090,
          endpoint: `/metrics`,
          exporter: 'prometheus',
        },
        tracing: {
          enabled: true,
          exporter: 'jaeger',
          endpoint: 'http://localhost:14268/api/traces',
          serviceName: 'honobp',
          serviceVersion: '1.0.0',
        },
        health: {
          enabled: true,
          endpoints: {
            health: `/health`,
            liveness: `/livez`,
            readiness: `/readyz`,
          },
        },
        logging: {
          level: 'info',
          colors: true,
        }
      }
    });
  })
  .get('/traces', async (c) => {
    return c.json({
      success: true,
      message: 'Trace information would be available through your tracing backend',
    });
  })
  .get('/metrics', async (c) => {
    return c.text('# Sample metrics\napi_requests_total{method="GET",path="/api/users"} 10');
  })
  .get('/tracing/:id', async (c) => {
    const id = c.req.param('id');
    return c.json({
      success: true,
      data: {
        enabled: true,
        exporter: 'jaeger',
        endpoint: 'http://localhost:14268/api/traces',
        id: id
      }
    });
  });

// Mount routes
app.route('/', observabilityRoutes);

export default app; 