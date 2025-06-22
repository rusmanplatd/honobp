import { describe, expect, it, beforeAll, afterAll, mock, beforeEach } from 'bun:test';
import app from '../index';
import { generateToken } from '../utils/jwt';
import * as rateLimiter from '../utils/rateLimiter';
import { createTestUser, cleanupTestUser, authenticatedRequest } from './helpers';
import { createTestEnvironment } from './setup';

// Set up test environment with automatic cleanup
createTestEnvironment();

// Mock the rate limiter module
mock.module('../utils/rateLimiter', () => ({
  isRateLimited: () => Promise.resolve(false),
  getRateLimitStatus: () => Promise.resolve({
    blocked: false,
    count: 5,
    remaining: 95,
    reset: Date.now() + 60000,
    blockExpires: null
  }),
  blockIp: () => Promise.resolve(true),
  unblockIp: () => Promise.resolve(true),
  resetRateLimit: () => Promise.resolve(true)
}));

describe('Observability System', () => {
  let adminToken: string;
  let adminUserId: number;
  const testIp = '192.168.1.100';
  
  beforeAll(async () => {
    // Create an admin user
    const adminUser = await createTestUser({
      name: 'Admin User',
      email: 'admin-observability@example.com',
      password: 'AdminPassword123!',
      emailVerified: true
    });
    
    if (!adminUser) {
      throw new Error('Failed to create admin user');
    }
    
    adminUserId = adminUser.id;
    
    // Generate admin token with necessary permissions
    adminToken = await generateToken(adminUser.id, adminUser.email, {
      roles: ['admin'],
      permissions: [
        'observability:read', 
        'metrics:read', 
        'traces:read',
        'rate-limits:read',
        'rate-limits:write'
      ]
    });
  });
  
  afterAll(async () => {
    // Clean up the admin user
    if (adminUserId) {
      await cleanupTestUser(adminUserId);
    }
  });
  
  beforeEach(() => {
    // Reset mocks before each test
    mock.restore();
  });
  
  describe('Observability Status', () => {
    it('should return observability status when authenticated with proper permissions', async () => {
      const res = await authenticatedRequest('/api/observability/status', {}, adminToken);
      
      expect(res.status).toBe(200);
      
      const data = await res.json() as { 
        success: boolean; 
        data: { 
          metrics: any; 
          tracing: any; 
          health: any; 
          logging: any; 
        } 
      };
      
      expect(data.success).toBe(true);
      expect(data.data).toBeDefined();
      expect(data.data.metrics).toBeDefined();
      expect(data.data.tracing).toBeDefined();
      expect(data.data.health).toBeDefined();
      expect(data.data.logging).toBeDefined();
    });
    
    it('should reject access without authentication', async () => {
      const res = await app.request('/api/observability/status');
      expect(res.status).toBe(401);
    });
  });
  
  describe('Metrics Endpoint', () => {
    it('should return metrics data when authenticated with proper permissions', async () => {
      const res = await authenticatedRequest('/api/observability/metrics', {}, adminToken);
      
      expect(res.status).toBe(200);
      
      // Metrics response should be text
      const text = await res.text();
      expect(typeof text).toBe('string');
    });
    
    it('should reject access without authentication', async () => {
      const res = await app.request('/api/observability/metrics');
      expect(res.status).toBe(401);
    });
  });
  
  describe('Tracing Endpoint', () => {
    it('should return tracing information when authenticated with proper permissions', async () => {
      const res = await authenticatedRequest('/api/observability/traces', {}, adminToken);
      
      expect(res.status).toBe(200);
      
      const data = await res.json() as { success: boolean };
      expect(data.success).toBe(true);
    });
    
    it('should reject access without authentication', async () => {
      const res = await app.request('/api/observability/traces');
      expect(res.status).toBe(401);
    });
  });
  
  describe('Rate Limiting Management', () => {
    it('should get rate limit status for an IP', async () => {
      const res = await authenticatedRequest(`/api/observability/rate-limits/${testIp}`, {}, adminToken);
      
      expect(res.status).toBe(200);
      
      const data = await res.json() as { 
        success: boolean; 
        data: { 
          limited: boolean; 
          count: number; 
          remaining: number; 
        } 
      };
      
      expect(data.success).toBe(true);
      expect(data.data).toBeDefined();
      expect(data.data.limited).toBeDefined();
      expect(data.data.count).toBeDefined();
      expect(data.data.remaining).toBeDefined();
    });
    
    it('should block an IP address', async () => {
      const res = await authenticatedRequest('/api/observability/rate-limits/block', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ip: testIp,
          duration: 3600000 // 1 hour
        })
      }, adminToken);
      
      expect(res.status).toBe(200);
      
      const data = await res.json() as { success: boolean };
      expect(data.success).toBe(true);
    });
    
    it('should unblock an IP address', async () => {
      const res = await authenticatedRequest('/api/observability/rate-limits/unblock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ip: testIp
        })
      }, adminToken);
      
      expect(res.status).toBe(200);
      
      const data = await res.json() as { success: boolean };
      expect(data.success).toBe(true);
    });
    
    it('should reset rate limit for an IP address', async () => {
      const res = await authenticatedRequest('/api/observability/rate-limits/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ip: testIp
        })
      }, adminToken);
      
      expect(res.status).toBe(200);
      
      const data = await res.json() as { success: boolean };
      expect(data.success).toBe(true);
    });
    
    it('should reject rate limit operations without proper permissions', async () => {
      // Create a limited user
      const limitedUser = await createTestUser({
        name: 'Limited User',
        email: 'limited-user@example.com',
        password: 'LimitedPassword123!',
        emailVerified: true
      });
      
      if (!limitedUser) {
        throw new Error('Failed to create limited user');
      }
      
      // Generate a token without rate-limits:write permission
      const limitedToken = await generateToken(limitedUser.id, limitedUser.email, {
        roles: ['user'],
        permissions: ['observability:read']
      });
      
      const res = await authenticatedRequest('/api/observability/rate-limits/block', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ip: testIp
        })
      }, limitedToken);
      
      expect(res.status).toBe(403);
      
      // Clean up
      await cleanupTestUser(limitedUser.id);
    });
    
    it('should validate input for rate limit operations', async () => {
      const res = await authenticatedRequest('/api/observability/rate-limits/block', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          // Missing required 'ip' field
          duration: 3600000
        })
      }, adminToken);
      
      expect(res.status).toBe(400);
    });
  });
}); 