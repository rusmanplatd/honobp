import { describe, expect, it, beforeAll, afterAll, mock } from 'bun:test';
import { db } from '../db';
import * as roleService from '../services/role.service';
import * as permissionService from '../services/permission.service';
import { roles, permissions, rolePermissions } from '../db/schema';
import { eq } from 'drizzle-orm';

describe('Role Service', () => {
  let testRoleId: number;
  let testPermissionId: number;
  
  // Test data
  const testRole = {
    name: 'test-role',
    description: 'Test role for unit tests'
  };
  
  const testPermission = {
    name: 'test.permission',
    description: 'Test permission for unit tests'
  };
  
  // Set up test data
  beforeAll(async () => {
    // Create a test permission
    const [permission] = await db.insert(permissions)
      .values(testPermission)
      .returning();
    
    if (permission) {
      testPermissionId = permission.id;
    } else {
      throw new Error('Failed to create test permission');
    }
  });
  
  // Clean up test data
  afterAll(async () => {
    if (testRoleId) {
      await db.delete(rolePermissions).where(eq(rolePermissions.roleId, testRoleId));
      await db.delete(roles).where(eq(roles.id, testRoleId));
    }
    
    if (testPermissionId) {
      await db.delete(permissions).where(eq(permissions.id, testPermissionId));
    }
  });
  
  describe('Role Creation', () => {
    it('should create a new role', async () => {
      const role = await roleService.createRole(testRole);
      
      expect(role).toBeDefined();
      expect(role?.name).toBe(testRole.name);
      expect(role?.description).toBe(testRole.description);
      
      // Save the role ID for later tests
      if (role) {
        testRoleId = role.id;
      }
    });
    
    it('should not create a role with duplicate name', async () => {
      await expect(async () => {
        await roleService.createRole(testRole);
      }).toThrow();
    });
  });
  
  describe('Role Retrieval', () => {
    it('should get role by ID', async () => {
      const role = await roleService.getRoleById(testRoleId);
      
      expect(role).toBeDefined();
      expect(role?.id).toBe(testRoleId);
      expect(role?.name).toBe(testRole.name);
      expect(role?.description).toBe(testRole.description);
    });
    
    it('should get role by name', async () => {
      const role = await roleService.getRoleByName(testRole.name);
      
      expect(role).toBeDefined();
      expect(role?.id).toBe(testRoleId);
      expect(role?.name).toBe(testRole.name);
    });
    
    it('should return null for non-existent role ID', async () => {
      const role = await roleService.getRoleById(9999);
      expect(role).toBeNull();
    });
    
    it('should return null for non-existent role name', async () => {
      const role = await roleService.getRoleByName('nonexistent-role');
      expect(role).toBeNull();
    });
    
    it('should get all roles', async () => {
      const roles = await roleService.getAllRoles();
      
      expect(Array.isArray(roles)).toBe(true);
      expect(roles.length).toBeGreaterThan(0);
      
      const testRoleExists = roles.some(role => role.id === testRoleId);
      expect(testRoleExists).toBe(true);
    });
  });
  
  describe('Role Update', () => {
    it('should update role description', async () => {
      const updatedDescription = 'Updated test role description';
      
      const updatedRole = await roleService.updateRole(testRoleId, {
        description: updatedDescription
      });
      
      expect(updatedRole).toBeDefined();
      expect(updatedRole?.description).toBe(updatedDescription);
      
      // Verify the update persisted
      const role = await roleService.getRoleById(testRoleId);
      expect(role?.description).toBe(updatedDescription);
    });
    
    it('should not update to a name that already exists', async () => {
      // Create another role first
      const anotherRole = await roleService.createRole({
        name: 'another-test-role',
        description: 'Another test role'
      });
      
      // Try to update the first role to have the second role's name
      await expect(async () => {
        await roleService.updateRole(testRoleId, {
          name: 'another-test-role'
        });
      }).toThrow();
      
      // Clean up
      if (anotherRole) {
        await db.delete(roles).where(eq(roles.id, anotherRole.id));
      }
    });
  });
  
  describe('Role Permissions', () => {
    it('should add permission to role', async () => {
      const result = await roleService.addPermissionToRole(testRoleId, testPermission.name);
      expect(result).toBe(true);
      
      // Verify the permission was added
      const role = await roleService.getRoleById(testRoleId);
      expect(role?.permissions).toContain(testPermission.name);
    });
    
    it('should remove permission from role', async () => {
      const result = await roleService.removePermissionFromRole(testRoleId, testPermission.name);
      expect(result).toBe(true);
      
      // Verify the permission was removed
      const role = await roleService.getRoleById(testRoleId);
      expect(role?.permissions).not.toContain(testPermission.name);
    });
    
    it('should sync role permissions', async () => {
      const result = await roleService.syncRolePermissions(testRoleId, [testPermission.name]);
      expect(result).toBe(true);
      
      // Verify the permissions were synced
      const role = await roleService.getRoleById(testRoleId);
      expect(role?.permissions).toContain(testPermission.name);
      expect(role?.permissions.length).toBe(1);
    });
  });
  
  describe('Role Deletion', () => {
    it('should delete a role', async () => {
      const result = await roleService.deleteRole(testRoleId);
      expect(result).toBe(true);
      
      // Verify the role is gone
      const role = await roleService.getRoleById(testRoleId);
      expect(role).toBeNull();
      
      // Reset testRoleId to avoid cleanup errors
      testRoleId = 0;
    });
  });
}); 