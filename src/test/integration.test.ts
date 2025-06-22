import { describe, expect, it, beforeAll, afterAll } from 'bun:test';
import app from '../index';
import { createTestEnvironment as createTestSetup, resetTestTables } from './setup';
import { createTestEnvironment } from './fixtures';
import { authenticatedRequest } from './helpers';

// Set up test environment
createTestSetup();

describe('User Flow Integration Tests', () => {
  // Store fixtures and tokens
  let fixtures: any;
  let adminToken: string;
  let regularToken: string;
  let tenantAdminToken: string;
  
  // Set up test data
  beforeAll(async () => {
    // Create test environment with users and roles
    fixtures = await createTestEnvironment();
  });
  
  // Clean up after all tests
  afterAll(async () => {
    await resetTestTables();
  });
  
  describe('Authentication Flow', () => {
    it('should allow users to login and access appropriate resources', async () => {
      // Login as regular user
      const regularLoginRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: fixtures.users.regularUser.user.email,
          password: fixtures.users.regularUser.password
        })
      });
      
      expect(regularLoginRes.status).toBe(200);
      const regularData = await regularLoginRes.json() as { accessToken: string };
      regularToken = regularData.accessToken;
      
      // Login as admin user
      const adminLoginRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: fixtures.users.adminUser.user.email,
          password: fixtures.users.adminUser.password
        })
      });
      
      expect(adminLoginRes.status).toBe(200);
      const adminData = await adminLoginRes.json() as { accessToken: string };
      adminToken = adminData.accessToken;
      
      // Login as tenant admin
      const tenantAdminLoginRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: fixtures.users.tenantAdminUser.user.email,
          password: fixtures.users.tenantAdminUser.password
        })
      });
      
      expect(tenantAdminLoginRes.status).toBe(200);
      const tenantAdminData = await tenantAdminLoginRes.json() as { accessToken: string };
      tenantAdminToken = tenantAdminData.accessToken;
    });
    
    it('should reject login for unverified users if verification is required', async () => {
      // This test assumes email verification is required in the system
      // If it's not required in your system, this test may need adjustment
      const unverifiedLoginRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: fixtures.users.unverifiedUser.user.email,
          password: fixtures.users.unverifiedUser.password
        })
      });
      
      // If email verification is required, this should fail
      // If not required in your system, adjust this expectation
      expect([401, 403]).toContain(unverifiedLoginRes.status);
    });
  });
  
  describe('Authorization Flow', () => {
    it('should allow admin to access admin resources', async () => {
      // Admin should be able to list all users
      const allUsersRes = await authenticatedRequest('/api/users', {}, adminToken);
      expect(allUsersRes.status).toBe(200);
      
      const users = await allUsersRes.json() as any[];
      expect(Array.isArray(users)).toBe(true);
      expect(users.length).toBeGreaterThan(0);
    });
    
    it('should prevent regular user from accessing admin resources', async () => {
      // Regular user should not be able to list all users
      const allUsersRes = await authenticatedRequest('/api/users', {}, regularToken);
      expect([401, 403]).toContain(allUsersRes.status);
    });
    
    it('should allow tenant admin to access tenant management', async () => {
      // Tenant admin should be able to access tenant info
      const tenantInfoRes = await authenticatedRequest('/api/tenant', {}, tenantAdminToken);
      expect(tenantInfoRes.status).toBe(200);
    });
  });
  
  describe('User Management Flow', () => {
    let newUserId: number;
    
    it('should allow admin to create a new user', async () => {
      const createUserRes = await authenticatedRequest('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'New Test User',
          email: 'new-test-user@example.com',
          password: 'NewPassword123!'
        })
      }, adminToken);
      
      expect(createUserRes.status).toBe(201);
      
      const newUser = await createUserRes.json() as { id: number };
      expect(newUser.id).toBeDefined();
      newUserId = newUser.id;
    });
    
    it('should allow admin to update a user', async () => {
      const updateUserRes = await authenticatedRequest(`/api/users/${newUserId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Updated Test User'
        })
      }, adminToken);
      
      expect(updateUserRes.status).toBe(200);
      
      // Verify the update
      const getUserRes = await authenticatedRequest(`/api/users/${newUserId}`, {}, adminToken);
      expect(getUserRes.status).toBe(200);
      
      const updatedUser = await getUserRes.json() as { name: string };
      expect(updatedUser.name).toBe('Updated Test User');
    });
    
    it('should allow admin to delete a user', async () => {
      const deleteUserRes = await authenticatedRequest(`/api/users/${newUserId}`, {
        method: 'DELETE'
      }, adminToken);
      
      expect(deleteUserRes.status).toBe(200);
      
      // Verify the deletion
      const getUserRes = await authenticatedRequest(`/api/users/${newUserId}`, {}, adminToken);
      expect(getUserRes.status).toBe(404);
    });
  });
  
  describe('Role Management Flow', () => {
    let newRoleId: number;
    
    it('should allow admin to create a new role', async () => {
      const createRoleRes = await authenticatedRequest('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'New Test Role',
          description: 'A test role created by integration tests'
        })
      }, adminToken);
      
      expect(createRoleRes.status).toBe(201);
      
      const newRole = await createRoleRes.json() as { id: number };
      expect(newRole.id).toBeDefined();
      newRoleId = newRole.id;
    });
    
    it('should allow admin to assign permissions to a role', async () => {
      const assignPermissionsRes = await authenticatedRequest(`/api/roles/${newRoleId}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          permissions: ['users.read', 'roles.read']
        })
      }, adminToken);
      
      expect(assignPermissionsRes.status).toBe(200);
      
      // Verify the permissions
      const getRoleRes = await authenticatedRequest(`/api/roles/${newRoleId}`, {}, adminToken);
      expect(getRoleRes.status).toBe(200);
      
      const role = await getRoleRes.json() as { permissions: string[] };
      expect(role.permissions).toContain('users.read');
      expect(role.permissions).toContain('roles.read');
    });
    
    it('should allow admin to delete a role', async () => {
      const deleteRoleRes = await authenticatedRequest(`/api/roles/${newRoleId}`, {
        method: 'DELETE'
      }, adminToken);
      
      expect(deleteRoleRes.status).toBe(200);
      
      // Verify the deletion
      const getRoleRes = await authenticatedRequest(`/api/roles/${newRoleId}`, {}, adminToken);
      expect(getRoleRes.status).toBe(404);
    });
  });
}); 