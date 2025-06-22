import { describe, expect, it, beforeAll, afterAll } from 'bun:test';
import app from '../index';
import { db } from '../db';
import { tenants, users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../utils/auth';
import { generateToken } from '../utils/jwt';

describe('Tenant System', () => {
  // Test data
  let testTenantId: number;
  let adminUserId: number;
  let userToken: string;
  
  const testTenant = {
    name: 'Test Tenant',
    domain: 'test-tenant.example.com',
    settings: JSON.stringify({
      theme: 'light',
      features: {
        mfa: true,
        sso: false
      }
    })
  };
  
  const adminUser = {
    name: 'Tenant Admin',
    email: 'tenant-admin@example.com',
    password: 'AdminPass123!'
  };
  
  // Setup test data
  beforeAll(async () => {
    try {
      // Create test tenant
      const [tenant] = await db.insert(tenants)
        .values({
          name: testTenant.name,
          domain: testTenant.domain,
          settings: testTenant.settings
        })
        .returning();
      
      if (tenant) {
        testTenantId = tenant.id;
      } else {
        throw new Error('Failed to create test tenant');
      }
      
      // Create admin user for this tenant
      const hashedPassword = await hashPassword(adminUser.password);
      const [user] = await db.insert(users)
        .values({
          name: adminUser.name,
          email: adminUser.email,
          password: hashedPassword,
          tenantId: testTenantId
        })
        .returning();
      
      if (user) {
        adminUserId = user.id;
        // Generate token for this user
        userToken = await generateToken(user.id, user.email, testTenantId);
      } else {
        throw new Error('Failed to create admin user');
      }
    } catch (error) {
      console.error('Error setting up test data:', error);
      throw error;
    }
  });
  
  // Clean up test data
  afterAll(async () => {
    if (adminUserId) {
      await db.delete(users).where(eq(users.id, adminUserId));
    }
    
    if (testTenantId) {
      await db.delete(tenants).where(eq(tenants.id, testTenantId));
    }
  });
  
  describe('Tenant Creation and Management', () => {
    it('should get tenant details', async () => {
      const res = await app.request(`/api/tenants/${testTenantId}`, {
        headers: {
          'Authorization': `Bearer ${userToken}`
        }
      });
      
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.id).toBe(testTenantId);
      expect(data.name).toBe(testTenant.name);
      expect(data.domain).toBe(testTenant.domain);
    });
    
    it('should update tenant settings', async () => {
      const updatedSettings = {
        theme: 'dark',
        features: {
          mfa: true,
          sso: true
        }
      };
      
      const res = await app.request(`/api/tenants/${testTenantId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${userToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          settings: JSON.stringify(updatedSettings)
        })
      });
      
      expect(res.status).toBe(200);
      
      // Verify the update
      const getRes = await app.request(`/api/tenants/${testTenantId}`, {
        headers: {
          'Authorization': `Bearer ${userToken}`
        }
      });
      
      const data = await getRes.json();
      const parsedSettings = JSON.parse(data.settings);
      expect(parsedSettings.theme).toBe(updatedSettings.theme);
      expect(parsedSettings.features.sso).toBe(updatedSettings.features.sso);
    });
  });
  
  describe('Tenant Users', () => {
    let regularUserId: number;
    
    beforeAll(async () => {
      // Create a regular user in the tenant
      const hashedPassword = await hashPassword('UserPass123!');
      const [user] = await db.insert(users)
        .values({
          name: 'Regular User',
          email: 'regular-user@example.com',
          password: hashedPassword,
          tenantId: testTenantId
        })
        .returning();
      
      if (user) {
        regularUserId = user.id;
      }
    });
    
    afterAll(async () => {
      if (regularUserId) {
        await db.delete(users).where(eq(users.id, regularUserId));
      }
    });
    
    it('should list users in the tenant', async () => {
      const res = await app.request(`/api/tenants/${testTenantId}/users`, {
        headers: {
          'Authorization': `Bearer ${userToken}`
        }
      });
      
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(Array.isArray(data)).toBe(true);
      expect(data.length).toBeGreaterThanOrEqual(2); // Admin + regular user
      
      // Check if our users are in the list
      const userIds = data.map((user: any) => user.id);
      expect(userIds).toContain(adminUserId);
      expect(userIds).toContain(regularUserId);
    });
  });
  
  describe('Multi-tenancy', () => {
    let secondTenantId: number;
    let secondTenantUserId: number;
    let secondTenantToken: string;
    
    beforeAll(async () => {
      try {
        // Create second tenant
        const [tenant] = await db.insert(tenants)
          .values({
            name: 'Second Tenant',
            domain: 'second-tenant.example.com'
          })
          .returning();
        
        if (tenant) {
          secondTenantId = tenant.id;
          
          // Create user in second tenant
          const hashedPassword = await hashPassword('SecondPass123!');
          const [user] = await db.insert(users)
            .values({
              name: 'Second Tenant User',
              email: 'second-tenant-user@example.com',
              password: hashedPassword,
              tenantId: secondTenantId
            })
            .returning();
          
          if (user) {
            secondTenantUserId = user.id;
            secondTenantToken = await generateToken(user.id, user.email, secondTenantId);
          }
        }
      } catch (error) {
        console.error('Error setting up second tenant:', error);
      }
    });
    
    afterAll(async () => {
      if (secondTenantUserId) {
        await db.delete(users).where(eq(users.id, secondTenantUserId));
      }
      
      if (secondTenantId) {
        await db.delete(tenants).where(eq(tenants.id, secondTenantId));
      }
    });
    
    it('should isolate data between tenants', async () => {
      // First tenant user should not see second tenant data
      const res1 = await app.request(`/api/tenants/${secondTenantId}`, {
        headers: {
          'Authorization': `Bearer ${userToken}`
        }
      });
      
      expect(res1.status).toBe(403); // Forbidden
      
      // Second tenant user should not see first tenant data
      const res2 = await app.request(`/api/tenants/${testTenantId}`, {
        headers: {
          'Authorization': `Bearer ${secondTenantToken}`
        }
      });
      
      expect(res2.status).toBe(403); // Forbidden
    });
    
    it('should properly identify tenant from token', async () => {
      // Get current user profile with tenant info
      const res1 = await app.request('/api/profile', {
        headers: {
          'Authorization': `Bearer ${userToken}`
        }
      });
      
      const profile1 = await res1.json();
      expect(profile1.tenantId).toBe(testTenantId);
      
      // Second user profile
      const res2 = await app.request('/api/profile', {
        headers: {
          'Authorization': `Bearer ${secondTenantToken}`
        }
      });
      
      const profile2 = await res2.json();
      expect(profile2.tenantId).toBe(secondTenantId);
    });
  });
}); 