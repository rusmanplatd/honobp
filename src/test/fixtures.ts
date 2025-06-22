/**
 * Test fixtures for common test data
 */

import { createTestUser, createTestRole, assignRoleToUser } from './helpers';
import type { User, Role } from '../db/schema';

/**
 * User fixture types
 */
export interface UserFixture {
  user: User;
  password: string;
  roles?: Role[];
}

/**
 * Creates standard test users with different roles
 */
export async function createTestUsers(): Promise<Record<string, UserFixture>> {
  const fixtures: Record<string, UserFixture> = {};

  // Regular user
  const regularUser = await createTestUser({
    name: 'Regular User',
    email: 'regular-user@example.com',
    password: 'RegularPassword123!',
    emailVerified: true
  });

  if (regularUser) {
    fixtures.regularUser = {
      user: regularUser,
      password: 'RegularPassword123!',
    };
  }

  // Admin user
  const adminUser = await createTestUser({
    name: 'Admin User',
    email: 'admin-user@example.com',
    password: 'AdminPassword123!',
    emailVerified: true
  });

  if (adminUser) {
    fixtures.adminUser = {
      user: adminUser,
      password: 'AdminPassword123!',
    };

    // Create admin role
    const adminRole = await createTestRole('admin', [
      'users.create', 'users.read', 'users.update', 'users.delete',
      'roles.create', 'roles.read', 'roles.update', 'roles.delete'
    ]);

    if (adminRole) {
      await assignRoleToUser(adminUser.id, adminRole.id);
      fixtures.adminUser.roles = [adminRole];
    }
  }

  // Tenant admin user
  const tenantAdminUser = await createTestUser({
    name: 'Tenant Admin',
    email: 'tenant-admin@example.com',
    password: 'TenantAdmin123!',
    emailVerified: true
  });

  if (tenantAdminUser) {
    fixtures.tenantAdminUser = {
      user: tenantAdminUser,
      password: 'TenantAdmin123!',
    };

    // Create tenant admin role
    const tenantAdminRole = await createTestRole('tenant-admin', [
      'tenant.manage', 'users.read', 'users.create'
    ]);

    if (tenantAdminRole) {
      await assignRoleToUser(tenantAdminUser.id, tenantAdminRole.id);
      fixtures.tenantAdminUser.roles = [tenantAdminRole];
    }
  }

  // Unverified user
  const unverifiedUser = await createTestUser({
    name: 'Unverified User',
    email: 'unverified-user@example.com',
    password: 'Unverified123!',
    emailVerified: false
  });

  if (unverifiedUser) {
    fixtures.unverifiedUser = {
      user: unverifiedUser,
      password: 'Unverified123!',
    };
  }

  return fixtures;
}

/**
 * Creates test roles with permissions
 */
export async function createTestRoles(): Promise<Record<string, Role>> {
  const fixtures: Record<string, Role> = {};

  // User role
  const userRole = await createTestRole('user', ['users.read']);
  if (userRole) {
    fixtures.userRole = userRole;
  }

  // Editor role
  const editorRole = await createTestRole('editor', [
    'users.read', 
    'content.create', 
    'content.read', 
    'content.update'
  ]);
  if (editorRole) {
    fixtures.editorRole = editorRole;
  }

  // Viewer role
  const viewerRole = await createTestRole('viewer', [
    'content.read'
  ]);
  if (viewerRole) {
    fixtures.viewerRole = viewerRole;
  }

  return fixtures;
}

/**
 * Creates a complete test environment with users and roles
 */
export async function createTestEnvironment() {
  const users = await createTestUsers();
  const roles = await createTestRoles();
  
  return {
    users,
    roles
  };
} 