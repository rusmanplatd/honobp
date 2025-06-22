import { describe, expect, it, beforeAll, afterAll } from 'bun:test';
import { app } from '../index';
import { db } from '../db';
import { users, tenants, userTenants } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { hashPassword } from '../utils/auth';
import { generateToken } from '../utils/jwt';

describe('Multi-tenant User System', () => {
  let testUser1Id: number;
  let testUser2Id: number;
  let testTenant1Id: number;
  let testTenant2Id: number;
  let testTenant3Id: number;
  let adminToken: string;
  
  beforeAll(async () => {
    // Create test tenants
    const [tenant1] = await db.insert(tenants)
      .values({
        name: 'Test Tenant 1',
        domain: 'test1.example.com',
        status: 'active'
      })
      .returning();
    
    const [tenant2] = await db.insert(tenants)
      .values({
        name: 'Test Tenant 2',
        domain: 'test2.example.com',
        status: 'active'
      })
      .returning();
    
    const [tenant3] = await db.insert(tenants)
      .values({
        name: 'Test Tenant 3',
        domain: 'test3.example.com',
        status: 'active'
      })
      .returning();
    
    testTenant1Id = tenant1.id;
    testTenant2Id = tenant2.id;
    testTenant3Id = tenant3.id;
    
    // Create test users
    const hashedPassword = await hashPassword('TestPassword123!');
    
    const [user1] = await db.insert(users)
      .values({
        name: 'Test User 1',
        email: 'test-user1@example.com',
        password: hashedPassword,
        emailVerified: true,
        active: true
      })
      .returning();
    
    const [user2] = await db.insert(users)
      .values({
        name: 'Test User 2',
        email: 'test-user2@example.com',
        password: hashedPassword,
        emailVerified: true,
        active: true
      })
      .returning();
    
    testUser1Id = user1.id;
    testUser2Id = user2.id;
    
    // Associate users with tenants
    await db.insert(userTenants)
      .values({
        userId: testUser1Id,
        tenantId: testTenant1Id,
        isPrimary: true
      });
    
    await db.insert(userTenants)
      .values({
        userId: testUser2Id,
        tenantId: testTenant2Id,
        isPrimary: true
      });
    
    // Generate admin token
    adminToken = await generateToken(testUser1Id, 'test-user1@example.com', {
      tenantIds: [testTenant1Id],
      primaryTenantId: testTenant1Id,
      currentTenantId: testTenant1Id,
      roles: ['admin']
    });
  });
  
  afterAll(async () => {
    // Clean up
    await db.delete(userTenants)
      .where(
        eq(userTenants.userId, testUser1Id) || 
        eq(userTenants.userId, testUser2Id)
      );
    
    await db.delete(users)
      .where(
        eq(users.id, testUser1Id) || 
        eq(users.id, testUser2Id)
      );
    
    await db.delete(tenants)
      .where(
        eq(tenants.id, testTenant1Id) || 
        eq(tenants.id, testTenant2Id) || 
        eq(tenants.id, testTenant3Id)
      );
  });
  
  it('should add a user to a tenant', async () => {
    const res = await app.request(`/api/tenants/${testTenant3Id}/users`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        userId: testUser1Id,
        isPrimary: false
      })
    });
    
    expect(res.status).toBe(200);
    
    const data = await res.json();
    expect(data.success).toBe(true);
    
    // Verify the user was added to the tenant
    const relation = await db
      .select()
      .from(userTenants)
      .where(
        and(
          eq(userTenants.userId, testUser1Id),
          eq(userTenants.tenantId, testTenant3Id)
        )
      );
    
    expect(relation.length).toBe(1);
    expect(relation[0].isPrimary).toBe(false);
  });
  
  it('should set a tenant as primary for a user', async () => {
    const res = await app.request(`/api/tenants/${testTenant3Id}/users/${testUser1Id}/primary`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`
      }
    });
    
    expect(res.status).toBe(200);
    
    const data = await res.json();
    expect(data.success).toBe(true);
    
    // Verify the tenant is now primary
    const relations = await db
      .select()
      .from(userTenants)
      .where(eq(userTenants.userId, testUser1Id));
    
    const primaryTenant = relations.find(r => r.isPrimary);
    expect(primaryTenant).toBeDefined();
    expect(primaryTenant?.tenantId).toBe(testTenant3Id);
    
    // Verify the old primary tenant is no longer primary
    const oldPrimaryTenant = relations.find(r => r.tenantId === testTenant1Id);
    expect(oldPrimaryTenant).toBeDefined();
    expect(oldPrimaryTenant?.isPrimary).toBe(false);
  });
  
  it('should remove a user from a tenant', async () => {
    const res = await app.request(`/api/tenants/${testTenant3Id}/users/${testUser1Id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${adminToken}`
      }
    });
    
    expect(res.status).toBe(200);
    
    const data = await res.json();
    expect(data.success).toBe(true);
    
    // Verify the user was removed from the tenant
    const relation = await db
      .select()
      .from(userTenants)
      .where(
        and(
          eq(userTenants.userId, testUser1Id),
          eq(userTenants.tenantId, testTenant3Id)
        )
      );
    
    expect(relation.length).toBe(0);
    
    // Verify the user still has a primary tenant
    const relations = await db
      .select()
      .from(userTenants)
      .where(eq(userTenants.userId, testUser1Id));
    
    const primaryTenant = relations.find(r => r.isPrimary);
    expect(primaryTenant).toBeDefined();
  });
  
  it('should login user with tenant selection', async () => {
    // Add user to multiple tenants
    await db.insert(userTenants)
      .values({
        userId: testUser1Id,
        tenantId: testTenant2Id,
        isPrimary: false
      });
    
    await db.insert(userTenants)
      .values({
        userId: testUser1Id,
        tenantId: testTenant3Id,
        isPrimary: false
      });
    
    // Login with specific tenant
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'test-user1@example.com',
        password: 'TestPassword123!',
        tenantId: testTenant2Id
      })
    });
    
    expect(res.status).toBe(200);
    
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.data.user.tenantIds).toContain(testTenant1Id);
    expect(data.data.user.tenantIds).toContain(testTenant2Id);
    expect(data.data.user.tenantIds).toContain(testTenant3Id);
    
    // Cleanup
    await db.delete(userTenants)
      .where(
        and(
          eq(userTenants.userId, testUser1Id),
          eq(userTenants.tenantId, testTenant2Id)
        )
      );
    
    await db.delete(userTenants)
      .where(
        and(
          eq(userTenants.userId, testUser1Id),
          eq(userTenants.tenantId, testTenant3Id)
        )
      );
  });
}); 