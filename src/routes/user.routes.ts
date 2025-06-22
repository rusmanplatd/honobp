import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { 
  getAllUsers, 
  getUserById, 
  createUser,
  bulkCreateUsers,
  updateUser,
  bulkUpdateUsers,
  deleteUser,
  bulkDeleteUsers,
  getCurrentUser,
  assignRolesToUser,
  checkUserPermissions,
  getUsersByRole,
  createUserSchema,
  updateUserSchema,
  bulkCreateUsersSchema
} from '../controllers/user.controller';
import { authenticate, hasPermission } from '../middlewares/auth';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authenticate);

// Apply permission middleware for specific routes
app.use('/bulk-create', hasPermission('users.create'));
app.use('/bulk-update', hasPermission('users.update'));
app.use('/bulk-delete', hasPermission('users.delete'));
app.use('/by-role', hasPermission('users.list'));

// Define routes with OpenAPI documentation
const userRoutes = new OpenAPIHono()
  .get('/', getAllUsers)
  .get('/:id', getUserById)
  .post('/', createUser)
  .put('/:id', updateUser)
  .delete('/:id', deleteUser)
  .post('/bulk-create', bulkCreateUsers)
  .post('/bulk-update', bulkUpdateUsers)
  .post('/bulk-delete', bulkDeleteUsers)
  .get('/me', getCurrentUser)
  .post('/:id/roles', assignRolesToUser)
  .post('/check-permissions', checkUserPermissions)
  .get('/by-role/:roleId', getUsersByRole);

// Mount user routes
app.route('/', userRoutes);

export default app; 