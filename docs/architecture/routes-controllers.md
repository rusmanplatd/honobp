# Routes and Controllers Architecture

## Overview

This document describes the separation of routes and controllers in the application architecture. The goal is to maintain a clear separation of concerns between route definitions and controller logic.

## Structure

### Controllers

Controllers are responsible for handling the business logic of the application. They:

- Process incoming requests
- Interact with services to perform operations
- Format and return responses

Controllers are located in the `src/controllers` directory and follow the naming convention `*.controller.ts`.

Example controller function:

```typescript
// src/controllers/user.controller.ts
export async function getAllUsers(c: Context) {
  try {
    // Extract query parameters
    const query = c.req.query('q');
    const page = parseInt(c.req.query('page') || '1', 10);
    const limit = parseInt(c.req.query('limit') || '20', 10);
    
    // Call service
    const result = await userService.getAllUsers({
      query,
      page,
      limit
    });

    // Return response
    return c.json(result);
  } catch (error) {
    logger.error('Error fetching users:', error);
    throw new HTTPException(500, { message: 'Failed to fetch users' });
  }
}
```

### Routes

Routes define the API endpoints and connect them to the appropriate controller functions. They:

- Define URL paths
- Specify HTTP methods
- Apply middlewares
- Link to controller functions

Routes are located in the `src/routes` directory and follow the naming convention `*.routes.ts`.

Example route definition:

```typescript
// src/routes/user.routes.ts
import { OpenAPIHono } from '@hono/zod-openapi';
import { 
  getAllUsers, 
  getUserById, 
  createUser 
} from '../controllers/user.controller';
import { authenticate, hasPermission } from '../middlewares/auth';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authenticate);

// Define routes
const userRoutes = new OpenAPIHono()
  .get('/', getAllUsers)
  .get('/:id', getUserById)
  .post('/', createUser);

// Mount user routes
app.route('/', userRoutes);

export default app;
```

## Benefits of Separation

1. **Clear Separation of Concerns**: Routes handle URL mapping and middleware application, while controllers handle business logic.

2. **Improved Testability**: Controllers can be tested independently from routes.

3. **Better Code Organization**: Easier to find and understand the code responsible for each part of the application.

4. **Reusability**: Controller functions can be reused across different routes if needed.

## Main Entry Point

All routes are imported and mounted in the main `src/routes/index.ts` file, which creates the application's API structure.

```typescript
// src/routes/index.ts
import { Hono } from 'hono';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
// ...other imports

const app = new Hono();

// Mount API routes
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
// ...other routes

export default app;
``` 