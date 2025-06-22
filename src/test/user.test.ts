import { describe, expect, it, beforeAll, afterAll, mock } from 'bun:test';
import { db } from '../db';
import * as userService from '../services/user.service';
import * as permissionService from '../services/permission.service';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';

// Mock the permission service to avoid actual DB calls for role assignments
mock.module('../services/permission.service', () => ({
  assignRoleToUser: () => Promise.resolve(true),
  syncRoles: () => Promise.resolve(true),
  getUserRoles: () => Promise.resolve(['user']),
  getUserPermissions: () => Promise.resolve(['users.read']),
}));

describe('User Service', () => {
  let testUserId: number;
  
  // Test user data
  const testUser = {
    name: 'Test User',
    email: 'test@example.com',
    password: 'Password123!'
  };
  
  // Clean up test data after all tests
  afterAll(async () => {
    if (testUserId) {
      await db.delete(users).where(eq(users.id, testUserId));
    }
  });
  
  describe('User Creation', () => {
    it('should create a new user', async () => {
      const user = await userService.createUser(testUser);
      
      expect(user).toBeDefined();
      expect(user?.name).toBe(testUser.name);
      expect(user?.email).toBe(testUser.email);
      
      // Save the user ID for later tests
      if (user) {
        testUserId = user.id;
      }
    });
    
    it('should not create a user with duplicate email', async () => {
      await expect(async () => {
        await userService.createUser(testUser);
      }).toThrow();
    });
  });
  
  describe('User Retrieval', () => {
    it('should get user by ID', async () => {
      const user = await userService.getUserById(testUserId);
      
      expect(user).toBeDefined();
      expect(user?.id).toBe(testUserId);
      expect(user?.name).toBe(testUser.name);
      expect(user?.email).toBe(testUser.email);
    });
    
    it('should get user by email', async () => {
      const user = await userService.getUserByEmail(testUser.email);
      
      expect(user).toBeDefined();
      expect(user?.id).toBe(testUserId);
      expect(user?.name).toBe(testUser.name);
    });
    
    it('should return null for non-existent user ID', async () => {
      const user = await userService.getUserById(9999);
      expect(user).toBeNull();
    });
    
    it('should return null for non-existent email', async () => {
      const user = await userService.getUserByEmail('nonexistent@example.com');
      expect(user).toBeNull();
    });
  });
  
  describe('User Update', () => {
    it('should update user name', async () => {
      const updatedName = 'Updated Test User';
      
      const updatedUser = await userService.updateUser(testUserId, {
        name: updatedName
      });
      
      expect(updatedUser).toBeDefined();
      expect(updatedUser?.name).toBe(updatedName);
      
      // Verify the update persisted
      const user = await userService.getUserById(testUserId);
      expect(user?.name).toBe(updatedName);
    });
    
    it('should not update to an email that already exists', async () => {
      // Create another user first
      const anotherUser = await userService.createUser({
        name: 'Another User',
        email: 'another@example.com',
        password: 'Password123!'
      });
      
      // Try to update the first user to have the second user's email
      await expect(async () => {
        await userService.updateUser(testUserId, {
          email: 'another@example.com'
        });
      }).toThrow();
      
      // Clean up
      if (anotherUser) {
        await db.delete(users).where(eq(users.id, anotherUser.id));
      }
    });
  });
  
  describe('User Deletion', () => {
    it('should delete a user', async () => {
      const result = await userService.deleteUser(testUserId);
      expect(result).toBe(true);
      
      // Verify the user is gone
      const user = await userService.getUserById(testUserId);
      expect(user).toBeNull();
    });
  });
}); 