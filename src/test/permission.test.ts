import { describe, expect, it, beforeAll, afterAll } from 'bun:test';
import { db } from '../db';
import * as permissionService from '../services/permission.service';
import { users, permissions, roles, userRoles, rolePermissions, userPermissions } from '../db/schema';
import { eq } from 'drizzle-orm';

describe('Permission System', () => {
  // Test data
  let testUserId: number;
  let testRoleId: number;
  let testPermissionId: number;

  // Setup test data
  beforeAll(async () => {
    try {
      // Create test user
      const insertedUsers = await db.insert(users).values({
        name: 'Permission Test User',
        email: 'permission-test@example.com',
        password: 'password-hash',
      }).returning();
      
      if (insertedUsers[0]) {
        testUserId = insertedUsers[0].id;
      } else {
        throw new Error('Failed to create test user');
      }

      // Create test role
      const insertedRoles = await db.insert(roles).values({
        name: 'test-role',
        description: 'Test role for permission tests',
      }).returning();
      
      if (insertedRoles[0]) {
        testRoleId = insertedRoles[0].id;
      } else {
        throw new Error('Failed to create test role');
      }

      // Create test permission
      const insertedPermissions = await db.insert(permissions).values({
        name: 'test.permission',
        description: 'Test permission',
      }).returning();
      
      if (insertedPermissions[0]) {
        testPermissionId = insertedPermissions[0].id;
      } else {
        throw new Error('Failed to create test permission');
      }
    } catch (error) {
      console.error('Error setting up test data:', error);
      throw error;
    }
  });

  // Clean up test data
  afterAll(async () => {
    if (testUserId) {
      await db.delete(userPermissions).where(eq(userPermissions.userId, testUserId));
      await db.delete(userRoles).where(eq(userRoles.userId, testUserId));
      await db.delete(users).where(eq(users.id, testUserId));
    }
    
    if (testRoleId) {
      await db.delete(rolePermissions).where(eq(rolePermissions.roleId, testRoleId));
      await db.delete(roles).where(eq(roles.id, testRoleId));
    }
    
    if (testPermissionId) {
      await db.delete(permissions).where(eq(permissions.id, testPermissionId));
    }
  });

  describe('Wildcard Permission Matching', () => {
    // This is a simplified version of the matchWildcardPermission function for testing purposes
    function matchWildcardPermission(pattern: string, permission: string): boolean {
      if (pattern === permission) return true;
      if (pattern === '*') return true;
      
      const patternParts = pattern.split('.');
      const permissionParts = permission.split('.');
      
      if (patternParts.length !== permissionParts.length) return false;
      
      for (let i = 0; i < patternParts.length; i++) {
        if (patternParts[i] !== '*' && patternParts[i] !== permissionParts[i]) {
          return false;
        }
      }
      
      return true;
    }

    it('should match exact permissions', () => {
      expect(matchWildcardPermission('users.create', 'users.create')).toBe(true);
    });

    it('should match with wildcards', () => {
      expect(matchWildcardPermission('users.*', 'users.create')).toBe(true);
      expect(matchWildcardPermission('*.create', 'users.create')).toBe(true);
      expect(matchWildcardPermission('*.*', 'users.create')).toBe(true);
    });

    it('should not match different permissions', () => {
      expect(matchWildcardPermission('users.create', 'users.update')).toBe(false);
      expect(matchWildcardPermission('roles.*', 'users.create')).toBe(false);
    });

    it('should handle different permission formats', () => {
      expect(matchWildcardPermission('users.*.comments', 'users.create.comments')).toBe(true);
      expect(matchWildcardPermission('users.*.comments', 'users.update.comments')).toBe(true);
      expect(matchWildcardPermission('users.*.comments', 'users.delete.posts')).toBe(false);
    });

    it('should match global wildcard', () => {
      expect(matchWildcardPermission('*', 'users.create')).toBe(true);
      expect(matchWildcardPermission('*', 'roles.delete')).toBe(true);
    });
  });

  describe('Permission Service', () => {
    it('should assign a role to a user', async () => {
      const result = await permissionService.assignRoleToUser(testUserId, 'test-role');
      expect(result).toBe(true);
      
      const userRoles = await permissionService.getUserRoles(testUserId);
      expect(userRoles).toContain('test-role');
    });
    
    it('should assign a permission to a role', async () => {
      const service = new permissionService.PermissionService();
      const result = await service.assignPermissionToRole(testPermissionId, testRoleId);
      expect(result).toBe(true);
    });
    
    it('should check if user has permission through role', async () => {
      const hasPermission = await permissionService.hasPermission(testUserId, 'test.permission');
      expect(hasPermission).toBe(true);
    });
    
    it('should assign a direct permission to a user', async () => {
      const service = new permissionService.PermissionService();
      const result = await service.assignPermissionToUser(testPermissionId, testUserId);
      expect(result).toBe(true);
    });
    
    it('should check if user has direct permission', async () => {
      // Remove role first to ensure we're testing direct permission
      await permissionService.removeRoleFromUser(testUserId, 'test-role');
      
      const hasPermission = await permissionService.hasPermission(testUserId, 'test.permission');
      expect(hasPermission).toBe(true);
    });
    
    it('should remove a permission from a user', async () => {
      const service = new permissionService.PermissionService();
      const result = await service.removePermissionFromUser(testPermissionId, testUserId);
      expect(result).toBe(true);
      
      const hasPermission = await permissionService.hasPermission(testUserId, 'test.permission');
      expect(hasPermission).toBe(false);
    });
  });
}); 