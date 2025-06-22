import { OpenAPIHono } from '@hono/zod-openapi';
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

// Define user routes
app.get('/', getAllUsers);
app.get('/:id', getUserById);
app.post('/', createUser);
app.put('/:id', updateUser);
app.delete('/:id', deleteUser);
app.post('/bulk-create', bulkCreateUsers);
app.post('/bulk-update', bulkUpdateUsers);
app.post('/bulk-delete', bulkDeleteUsers);
app.get('/me', getCurrentUser);
app.post('/:id/roles', assignRolesToUser);
app.post('/check-permissions', checkUserPermissions);
app.get('/by-role/:roleId', getUsersByRole);

export default app; 