import { describe, expect, it, beforeAll, afterAll, mock, beforeEach, afterEach } from 'bun:test';
import { db } from '../db';
import { users, passwordResetTokens } from '../db/schema';
import { eq } from 'drizzle-orm';
import { PasswordService } from '../services/password.service';
import * as emailModule from '../utils/email';
import * as passwordSecurityModule from '../utils/passwordSecurity';

// Mock the email sending function
mock.module('../utils/email', () => ({
  sendEmail: () => Promise.resolve(true)
}));

// Mock the password security module
mock.module('../utils/passwordSecurity', () => ({
  isPasswordBreached: async (password: string) => {
    // Mock implementation that flags common passwords as breached
    const commonBreachedPasswords = ['password123', 'qwerty123', '123456789'];
    return commonBreachedPasswords.includes(password);
  },
  calculatePasswordEntropy: (password: string) => {
    // Simple mock implementation
    let entropy = password.length * 2;
    if (/[A-Z]/.test(password)) entropy += 10;
    if (/[0-9]/.test(password)) entropy += 10;
    if (/[^A-Za-z0-9]/.test(password)) entropy += 15;
    return entropy;
  }
}));

describe('Password Service', () => {
  const passwordService = new PasswordService();
  let testUserId: number;
  
  // Setup and cleanup for each test
  beforeEach(async () => {
    // Reset mocks
    mock.restore();
    
    // Re-mock the modules for each test
    mock.module('../utils/email', () => ({
      sendEmail: () => Promise.resolve(true)
    }));
    
    mock.module('../utils/passwordSecurity', () => ({
      isPasswordBreached: async (password: string) => {
        const commonBreachedPasswords = ['password123', 'qwerty123', '123456789'];
        return commonBreachedPasswords.includes(password);
      },
      calculatePasswordEntropy: (password: string) => {
        let entropy = password.length * 2;
        if (/[A-Z]/.test(password)) entropy += 10;
        if (/[0-9]/.test(password)) entropy += 10;
        if (/[^A-Za-z0-9]/.test(password)) entropy += 15;
        return entropy;
      }
    }));
  });
  
  afterEach(async () => {
    // Clean up test users after each test
    if (testUserId) {
      // Delete any password reset tokens
      await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, testUserId));
      // Delete the test user
      await db.delete(users).where(eq(users.id, testUserId));
      testUserId = 0;
    }
  });
  
  // Helper function to create a test user
  async function createTestUser(email: string, password: string) {
    // Delete any existing test users with this email
    await db.delete(users).where(eq(users.email, email));
    
    // Hash the password
    const hashedPassword = await passwordService.hashPassword(password);
    
    // Create a new test user
    const result = await db.insert(users).values({
      name: 'Test Password User',
      email: email,
      password: hashedPassword,
      emailVerified: true,
    }).returning();
    
    if (!result || result.length === 0) {
      throw new Error('Failed to create test user');
    }
    
    const user = result[0];
    testUserId = user.id;
    return user;
  }
  
  describe('Password Validation', () => {
    it('should validate a strong password', async () => {
      const result = await passwordService.validatePassword('StrongP@ss123');
      expect(result.valid).toBe(true);
      expect(result.errors.length).toBe(0);
    });
    
    it('should reject a password that is too short', async () => {
      const result = await passwordService.validatePassword('Short1!');
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('at least');
    });
    
    it('should reject a password without uppercase letters', async () => {
      const result = await passwordService.validatePassword('noupperletter123!');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one uppercase letter');
    });
    
    it('should reject a password without lowercase letters', async () => {
      const result = await passwordService.validatePassword('NOLOWERLETTER123!');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one lowercase letter');
    });
    
    it('should reject a password without numbers', async () => {
      const result = await passwordService.validatePassword('NoNumbers!@');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one number');
    });
    
    it('should reject a password without special characters', async () => {
      const result = await passwordService.validatePassword('NoSpecialChars123');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Password must contain at least one special character');
    });
    
    it('should reject passwords that have been breached', async () => {
      // Use the mock to test a known breached password
      const result = await passwordService.validatePassword('password123');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('This password has been found in a data breach. Please choose a different password.');
    });
    
    it('should reject passwords with insufficient entropy', async () => {
      // Create a password service with high entropy requirements
      const highEntropyService = new PasswordService({
        minEntropy: 100 // Set a very high threshold that our mock won't reach
      });
      
      const result = await highEntropyService.validatePassword('SimplePass123!');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('not complex enough'))).toBe(true);
    });
    
    it('should handle errors during breach detection gracefully', async () => {
      // Mock the isPasswordBreached function to throw an error
      mock.module('../utils/passwordSecurity', () => ({
        isPasswordBreached: async () => { throw new Error('API unavailable'); },
        calculatePasswordEntropy: (password: string) => 70 // High enough to pass
      }));
      
      // Password should still validate if it meets other criteria
      const result = await passwordService.validatePassword('StrongP@ss123');
      expect(result.valid).toBe(true);
    });
  });
  
  describe('Password Hashing and Verification', () => {
    it('should hash a password securely', async () => {
      const password = 'TestPassword123!';
      const hashedPassword = await passwordService.hashPassword(password);
      
      // Hash should be different from original password
      expect(hashedPassword).not.toBe(password);
      
      // Hash should start with bcrypt identifier
      expect(hashedPassword.startsWith('$2')).toBe(true);
    });
    
    it('should verify a correct password', async () => {
      const password = 'TestPassword123!';
      const hashedPassword = await passwordService.hashPassword(password);
      
      const isValid = await passwordService.verifyPassword(password, hashedPassword);
      expect(isValid).toBe(true);
    });
    
    it('should reject an incorrect password', async () => {
      const password = 'TestPassword123!';
      const wrongPassword = 'WrongPassword123!';
      const hashedPassword = await passwordService.hashPassword(password);
      
      const isValid = await passwordService.verifyPassword(wrongPassword, hashedPassword);
      expect(isValid).toBe(false);
    });
  });
  
  describe('Account Locking', () => {
    it('should record failed login attempts', async () => {
      // Create a test user
      const email = 'failed-login@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Record a failed login attempt
      const result = await passwordService.recordFailedLoginAttempt(email);
      
      // Check that the attempt was recorded
      expect(result.locked).toBe(false);
      expect(result.attemptsLeft).toBeGreaterThan(0);
      
      // Check that the user record was updated
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      expect(updatedUser?.failedLoginAttempts).toBe(1);
      expect(updatedUser?.lastFailedLoginAt).toBeTruthy();
    });
    
    it('should lock an account after too many failed attempts', async () => {
      // Create a test user
      const email = 'lockable@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Record multiple failed login attempts
      let result;
      for (let i = 0; i < 5; i++) {
        result = await passwordService.recordFailedLoginAttempt(email);
      }
      
      // Check that the account is now locked
      expect(result?.locked).toBe(true);
      expect(result?.attemptsLeft).toBe(0);
      
      // Check that the user record was updated with a lock
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      expect(updatedUser?.lockedUntil).toBeTruthy();
      if (updatedUser?.lockedUntil) {
        expect(updatedUser.lockedUntil > new Date()).toBe(true);
      }
      
      // Check that isAccountLocked returns true
      const isLocked = await passwordService.isAccountLocked(user.id);
      expect(isLocked).toBe(true);
    });
    
    it('should reset failed login attempts', async () => {
      // Create a test user
      const email = 'reset-attempts@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Record a failed login attempt
      await passwordService.recordFailedLoginAttempt(email);
      
      // Reset the attempts
      await passwordService.resetFailedLoginAttempts(user.id);
      
      // Check that the user record was updated
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      expect(updatedUser?.failedLoginAttempts).toBe(0);
      expect(updatedUser?.lockedUntil).toBeNull();
    });
  });
  
  describe('Password Reset', () => {
    it('should create a password reset token', async () => {
      // Create a test user
      const email = 'reset-token@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Create a reset token
      const token = await passwordService.createPasswordResetToken(email);
      
      // Check that a token was created
      expect(token).toBeTruthy();
      
      // Check that the token was saved to the database
      const resetToken = await db.query.passwordResetTokens.findFirst({
        where: eq(passwordResetTokens.userId, user.id),
      });
      
      expect(resetToken).toBeTruthy();
      expect(resetToken?.token).toBe(token);
      expect(resetToken?.expiresAt).toBeTruthy();
      if (resetToken?.expiresAt) {
        expect(resetToken.expiresAt > new Date()).toBe(true);
      }
    });
    
    it('should verify a valid password reset token', async () => {
      // Create a test user
      const email = 'verify-token@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Create a reset token
      const token = await passwordService.createPasswordResetToken(email);
      expect(token).toBeTruthy();
      
      // Verify the token
      const userId = await passwordService.verifyPasswordResetToken(token || '');
      
      // Check that the token was verified and returned the correct user ID
      expect(userId).toBe(user.id);
    });
    
    it('should reject an invalid password reset token', async () => {
      // Try to verify an invalid token
      const userId = await passwordService.verifyPasswordResetToken('invalid-token');
      
      // Check that the token was not verified
      expect(userId).toBeNull();
    });
    
    it('should reset a password with a valid token', async () => {
      // Create a test user
      const email = 'reset-password@example.com';
      const oldPassword = 'OldPassword123!';
      const newPassword = 'NewPassword456@';
      const user = await createTestUser(email, oldPassword);
      
      // Create a reset token
      const token = await passwordService.createPasswordResetToken(email);
      expect(token).toBeTruthy();
      
      // Reset the password
      const result = await passwordService.resetPasswordWithToken(token || '', newPassword);
      
      // Check that the password was reset
      expect(result).toBe(true);
      
      // Check that the user record was updated
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      // Verify the new password works
      const isValidNew = await passwordService.verifyPassword(newPassword, updatedUser?.password || '');
      expect(isValidNew).toBe(true);
      
      // Verify the old password no longer works
      const isValidOld = await passwordService.verifyPassword(oldPassword, updatedUser?.password || '');
      expect(isValidOld).toBe(false);
      
      // Check that the token was deleted or is no longer available
      const resetToken = await db.query.passwordResetTokens.findFirst({
        where: eq(passwordResetTokens.userId, user.id),
      });
      
      // The implementation might either delete the token or set it to null/expired
      // So we'll just check that it's not a valid token anymore
      expect(resetToken?.token !== token).toBe(true);
    });
    
    it('should send a password reset email', async () => {
      // Spy on the sendEmail function
      const sendEmailSpy = mock(() => Promise.resolve(true));
      mock.module('../utils/email', () => ({
        sendEmail: sendEmailSpy
      }));
      
      // Create a test user
      const email = 'send-reset@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Send a reset email
      const resetUrl = 'https://example.com/reset';
      const result = await passwordService.sendPasswordResetEmail(email, resetUrl);
      
      // Check that the email was sent
      expect(result).toBe(true);
      expect(sendEmailSpy).toHaveBeenCalled();
      
      // Check that a token was created
      const resetToken = await db.query.passwordResetTokens.findFirst({
        where: eq(passwordResetTokens.userId, user.id),
      });
      
      expect(resetToken).toBeTruthy();
    });
  });
  
  describe('Password Change', () => {
    it('should change a password with correct current password', async () => {
      // Create a test user
      const email = 'change-password@example.com';
      const currentPassword = 'CurrentPassword123!';
      const newPassword = 'NewPassword456@';
      const user = await createTestUser(email, currentPassword);
      
      // Change the password
      const result = await passwordService.changePassword(user.id, currentPassword, newPassword);
      
      // Check that the password was changed
      expect(result.success).toBe(true);
      
      // Check that the user record was updated
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      // Verify the new password works
      const isValidNew = await passwordService.verifyPassword(newPassword, updatedUser?.password || '');
      expect(isValidNew).toBe(true);
      
      // Verify the old password no longer works
      const isValidOld = await passwordService.verifyPassword(currentPassword, updatedUser?.password || '');
      expect(isValidOld).toBe(false);
    });
    
    it('should reject password change with incorrect current password', async () => {
      // Create a test user
      const email = 'reject-change@example.com';
      const currentPassword = 'CurrentPassword123!';
      const wrongPassword = 'WrongPassword123!';
      const newPassword = 'NewPassword456@';
      const user = await createTestUser(email, currentPassword);
      
      // Try to change the password with wrong current password
      const result = await passwordService.changePassword(user.id, wrongPassword, newPassword);
      
      // Check that the password change was rejected
      expect(result.success).toBe(false);
      
      // Check that the user record was not updated
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      // Verify the original password still works
      const isValidOrig = await passwordService.verifyPassword(currentPassword, updatedUser?.password || '');
      expect(isValidOrig).toBe(true);
    });
    
    it('should require password reset', async () => {
      // Create a test user
      const email = 'require-reset@example.com';
      const user = await createTestUser(email, 'SecurePassword123!');
      
      // Require password reset
      const result = await passwordService.requirePasswordReset(user.id);
      
      // Check that the reset was required
      expect(result).toBe(true);
      
      // Check that the user record was updated
      const updatedUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
      });
      
      expect(updatedUser?.passwordResetRequired).toBe(true);
      
      // Check that isPasswordChangeRequired returns true
      const isRequired = await passwordService.isPasswordChangeRequired(user.id);
      expect(isRequired).toBe(true);
    });
  });
}); 