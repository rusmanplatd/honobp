/**
 * Mock authentication controller for testing
 */

import type { Context } from 'hono';

/**
 * Mock authentication service
 */
export const mockAuthService = {
  login: async (email: string, password: string) => {
    // Simulate successful login for test user
    if (email === 'test-user@example.com' && password === 'SecurePassword123!') {
      return {
        accessToken: 'mock_access_token',
        refreshToken: 'mock_refresh_token',
        user: {
          id: 1,
          email: 'test-user@example.com',
          name: 'Test User',
          emailVerified: true
        }
      };
    }
    
    // Simulate admin login
    if (email === 'admin-user@example.com' && password === 'AdminPassword123!') {
      return {
        accessToken: 'mock_admin_access_token',
        refreshToken: 'mock_admin_refresh_token',
        user: {
          id: 2,
          email: 'admin-user@example.com',
          name: 'Admin User',
          emailVerified: true
        }
      };
    }
    
    // Simulate failed login
    throw new Error('Invalid credentials');
  },
  
  refreshToken: async (refreshToken: string) => {
    if (refreshToken === 'mock_refresh_token' || refreshToken === 'mock_admin_refresh_token') {
      return {
        accessToken: 'new_mock_access_token',
        refreshToken: 'new_mock_refresh_token'
      };
    }
    
    throw new Error('Invalid refresh token');
  },
  
  logout: async (userId: number) => {
    return true;
  }
};

/**
 * Mock authentication controller
 */
export const mockAuthController = {
  login: async (c: Context) => {
    try {
      const body = await c.req.json();
      const { email, password } = body;
      
      try {
        const result = await mockAuthService.login(email, password);
        return c.json(result, 200);
      } catch (error) {
        return c.json({ error: 'Invalid credentials' }, 401);
      }
    } catch (error) {
      return c.json({ error: 'Invalid request' }, 400);
    }
  },
  
  refreshToken: async (c: Context) => {
    try {
      const body = await c.req.json();
      const { refreshToken } = body;
      
      if (!refreshToken) {
        return c.json({ error: 'Refresh token is required' }, 400);
      }
      
      try {
        const result = await mockAuthService.refreshToken(refreshToken);
        return c.json(result, 200);
      } catch (error) {
        return c.json({ error: 'Invalid refresh token' }, 401);
      }
    } catch (error) {
      return c.json({ error: 'Invalid request' }, 400);
    }
  },
  
  logout: async (c: Context) => {
    // Check for auth header
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    return c.json({ success: true }, 200);
  }
};

export default mockAuthController; 