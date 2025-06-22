import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { 
  getUserProfile, 
  updateUserProfile,
  userProfileResponseSchema,
  updateProfileSchema,
  errorResponseSchema
} from '../controllers/profile.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Define routes with OpenAPI documentation
const router = new OpenAPIHono()
  // Get user profile
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Profile'],
      summary: 'Get user profile',
      description: 'Get current user profile information',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User profile retrieved successfully',
          content: {
            'application/json': {
              schema: userProfileResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    getUserProfile
  )
  
  // Update user profile
  .openapi(
    createRoute({
      method: 'put',
      path: '/',
      tags: ['Profile'],
      summary: 'Update user profile',
      description: 'Update current user profile information',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateProfileSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Profile updated successfully',
          content: {
            'application/json': {
              schema: userProfileResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    updateUserProfile
  );

// Mount profile routes
app.route('/', router);

export default app; 