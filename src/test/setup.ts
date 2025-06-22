import { beforeAll, afterAll, beforeEach, afterEach, mock } from 'bun:test';
import { users, roles, permissions, userRoles, rolePermissions } from '../db/schema';
import { eq } from 'drizzle-orm';
import mockDb from './mocks/db-mock';
import mockAuthController from './mocks/auth-mock';
import mockProfileController from './mocks/profile-mock';

/**
 * Global test setup and teardown
 */

// Set test environment
process.env.NODE_ENV = 'test';

// Mock the database module
mock.module('../db', () => ({
  db: mockDb,
  closeDatabase: async () => {
    // No need to close mock DB
    return Promise.resolve();
  },
  schema: {
    users,
    roles,
    permissions,
    userRoles,
    rolePermissions
  }
}));

// Mock JWT functions to avoid circular dependency issues
mock.module('../utils/jwt', () => {
  // Return a modified version with mocked isTokenBlacklisted
  return {
    // Mock token generation
    generateToken: async (userId: number, email: string, options = {}) => {
      return `mock_token_${userId}_${email}`;
    },
    verifyToken: async (token: string) => {
      if (token.startsWith('mock_token_')) {
        const parts = token.split('_');
        return {
          sub: parts[2],
          email: parts[3],
          roles: ['admin'],
          permissions: ['observability.read']
        };
      }
      return null;
    },
    // Mock the blacklist check to always return false in tests
    isTokenBlacklisted: () => Promise.resolve(false),
  };
});

// Mock controllers
mock.module('../controllers/auth.controller', () => mockAuthController);
mock.module('../controllers/profile.controller', () => mockProfileController);

// Before all tests run
beforeAll(async () => {
  // Reset mock data
  mockDb._reset();
});

// After all tests complete
afterAll(async () => {
  // No need to close mock DB
});

// Optional: Reset mock data between test suites
export async function resetTestTables() {
  mockDb._reset();
}

/**
 * Helper function to create an isolated test environment
 * This can be used in individual test files to create a clean slate
 */
export function createTestEnvironment() {
  // Before each test in this environment
  beforeEach(async () => {
    await resetTestTables();
  });

  // After each test in this environment
  afterEach(async () => {
    await resetTestTables();
  });
}

/**
 * Helper function to skip cleanup for performance
 * Use this when you know tests won't interfere with each other
 */
export function createFastTestEnvironment() {
  // One-time setup before all tests in this environment
  beforeAll(async () => {
    await resetTestTables();
  });

  // One-time cleanup after all tests in this environment
  afterAll(async () => {
    await resetTestTables();
  });
} 