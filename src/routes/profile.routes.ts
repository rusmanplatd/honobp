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

const router = new OpenAPIHono();

// Apply tenant middleware
router.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
router.use('/*', authMiddleware);

  // Get user profile
  router.openapi(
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
router.route('/', router);

export default router; 