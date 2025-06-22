import { db } from '../db';
import { users, roles, userRoles, permissions, rolePermissions } from '../db/schema';
import { hashPassword } from '../utils/auth';
import { generateToken } from '../utils/jwt';
import { eq } from 'drizzle-orm';
import app from '../index';

/**
 * Creates a test user and returns the user object
 */
export async function createTestUser(userData: {
  name: string;
  email: string;
  password: string;
  emailVerified?: boolean;
}) {
  const hashedPassword = await hashPassword(userData.password);
  const [user] = await db.insert(users)
    .values({
      name: userData.name,
      email: userData.email,
      password: hashedPassword,
      emailVerified: userData.emailVerified ?? false
    })
    .returning();
  
  return user;
}

/**
 * Cleans up a test user by ID
 */
export async function cleanupTestUser(userId: number) {
  // First clean up any role assignments
  await db.delete(userRoles).where(eq(userRoles.userId, userId));
  // Then delete the user
  await db.delete(users).where(eq(users.id, userId));
}

/**
 * Creates a test role with optional permissions
 */
export async function createTestRole(roleName: string, permissionNames: string[] = []) {
  const [role] = await db.insert(roles)
    .values({ name: roleName })
    .returning();
  
  if (permissionNames.length > 0 && role) {
    // Find or create the permissions
    for (const permName of permissionNames) {
      let permission = await db.query.permissions.findFirst({
        where: eq(permissions.name, permName)
      });
      
      if (!permission) {
        const [newPerm] = await db.insert(permissions)
          .values({ name: permName })
          .returning();
        permission = newPerm;
      }
      
      if (permission) {
        await db.insert(rolePermissions)
          .values({
            roleId: role.id,
            permissionId: permission.id
          })
          .onConflictDoNothing();
      }
    }
  }
  
  return role;
}

/**
 * Cleans up a test role by ID
 */
export async function cleanupTestRole(roleId: number) {
  // First clean up any role-permission assignments
  await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
  // Then delete the role
  await db.delete(roles).where(eq(roles.id, roleId));
}

/**
 * Assigns a role to a user
 */
export async function assignRoleToUser(userId: number, roleId: number) {
  await db.insert(userRoles)
    .values({ userId, roleId })
    .onConflictDoNothing();
}

/**
 * Generates auth tokens for a user
 */
export async function generateAuthTokens(userId: number, email: string) {
  const accessToken = await generateToken(userId, email);
  const refreshToken = await generateToken(userId, email, { expiresIn: '7d' });
  
  return { accessToken, refreshToken };
}

/**
 * Makes an authenticated request to the API
 */
export async function authenticatedRequest(
  path: string,
  options: RequestInit = {},
  token?: string
) {
  const headers = new Headers(options.headers);
  
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  // Add content-type header for POST/PUT/PATCH requests
  if (['POST', 'PUT', 'PATCH'].includes(options.method || '')) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }
  
  return app.request(path, {
    ...options,
    headers
  });
}

/**
 * Test data generator for common test scenarios
 */
export const testData = {
  validUser: {
    name: 'Test User',
    email: 'test-user@example.com',
    password: 'SecurePassword123!'
  },
  adminUser: {
    name: 'Admin User',
    email: 'admin-user@example.com',
    password: 'AdminPassword123!'
  }
}; 