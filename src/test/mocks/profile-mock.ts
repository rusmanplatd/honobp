/**
 * Mock profile controller for testing
 */

import type { Context } from 'hono';

/**
 * Mock profile controller
 */
export const mockProfileController = {
  getProfile: async (c: Context) => {
    // Check for auth header
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const token = authHeader.substring(7);
    
    // Simple check for mock tokens
    if (token.startsWith('mock_token_') || token === 'mock_access_token' || token === 'new_mock_access_token') {
      return c.json({
        id: 1,
        name: 'Test User',
        email: 'test-user@example.com',
        emailVerified: true
      }, 200);
    }
    
    return c.json({ error: 'Invalid token' }, 401);
  },
  
  updateProfile: async (c: Context) => {
    // Check for auth header
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    try {
      const body = await c.req.json();
      
      return c.json({
        id: 1,
        name: body.name || 'Test User',
        email: 'test-user@example.com',
        emailVerified: true
      }, 200);
    } catch (error) {
      return c.json({ error: 'Invalid request' }, 400);
    }
  }
};

export default mockProfileController; 