import { describe, it, expect, mock, beforeEach, afterEach } from 'bun:test';
import { app } from '../index';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../utils/auth';
import { EmailVerificationService } from '../services/email-verification.service';
import * as emailModule from '../utils/email';

// Mock the email sending function
mock.module('../utils/email', () => ({
  sendEmail: () => Promise.resolve(true)
}));

describe('Email Verification Service', () => {
  const emailVerificationService = new EmailVerificationService();
  let testUserId: number;
  
  // Setup and cleanup for each test
  beforeEach(async () => {
    // Reset mocks
    mock.restore();
  });
  
  afterEach(async () => {
    // Clean up test users after each test
    if (testUserId) {
      await db.delete(users).where(eq(users.id, testUserId));
      testUserId = 0;
    }
  });
  
  // Helper function to create a test user
  async function createTestUser(email: string, emailVerified = false) {
    const password = 'TestPassword123!';
    const hashedPassword = await hashPassword(password);
    
    // Delete any existing test users with this email
    await db.delete(users).where(eq(users.email, email));
    
    // Create a new test user
    const result = await db.insert(users).values({
      name: 'Test Verification User',
      email: email,
      password: hashedPassword,
      emailVerified: emailVerified,
    }).returning();
    
    if (!result || result.length === 0) {
      throw new Error('Failed to create test user');
    }
    
    const user = result[0];
    testUserId = user.id;
    return user;
  }
  
  it('should generate a verification token', async () => {
    // Create a test user
    const user = await createTestUser('test-verification@example.com');
    
    // Generate verification token
    const token = await emailVerificationService.generateVerificationToken(user.id);
    
    // Check that token was generated
    expect(token).toBeTruthy();
    if (!token) {
      return; // Early return if token is null, though the test will fail above
    }
    
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(16);
    
    // Check that token was saved to user
    const updatedUser = await db.query.users.findFirst({
      where: eq(users.id, user.id),
    });
    
    expect(updatedUser?.emailVerificationToken).toBe(token);
    expect(updatedUser?.emailVerificationTokenExpiresAt).toBeTruthy();
  });
  
  it('should verify email with valid token', async () => {
    // Create a test user
    const user = await createTestUser('test-verification2@example.com');
    
    // Generate verification token
    const token = await emailVerificationService.generateVerificationToken(user.id);
    expect(token).toBeTruthy();
    
    // Verify email
    const result = await emailVerificationService.verifyEmail(token || '');
    
    // Check that verification succeeded
    expect(result).toBe(true);
    
    // Check that user is now verified
    const updatedUser = await db.query.users.findFirst({
      where: eq(users.id, user.id),
    });
    
    expect(updatedUser?.emailVerified).toBe(true);
    expect(updatedUser?.emailVerificationToken).toBeNull();
    expect(updatedUser?.emailVerificationTokenExpiresAt).toBeNull();
  });
  
  it('should reject invalid verification token', async () => {
    // Try to verify with invalid token
    const result = await emailVerificationService.verifyEmail('invalid-token');
    
    // Check that verification failed
    expect(result).toBe(false);
  });
  
  it('should check if email is verified', async () => {
    // Create a test user with verified email
    const user = await createTestUser('test-verification3@example.com', true);
    
    // Check verification status
    const isVerified = await emailVerificationService.isEmailVerified(user.id);
    
    // Check that status is correct
    expect(isVerified).toBe(true);
  });
  
  it('should send verification email with correct content', async () => {
    // Spy on the sendEmail function
    const sendEmailSpy = mock(() => Promise.resolve(true));
    mock.module('../utils/email', () => ({
      sendEmail: sendEmailSpy
    }));
    
    // Create a test user
    const user = await createTestUser('test-send-verification@example.com');
    
    // Send verification email
    const verificationUrl = 'https://example.com/verify';
    const result = await emailVerificationService.sendVerificationEmail(user.id, verificationUrl);
    
    // Check that email was sent
    expect(result).toBe(true);
    
    // Check that sendEmail was called with correct parameters
    expect(sendEmailSpy).toHaveBeenCalled();
    const callArgs = sendEmailSpy.mock.calls[0]?.[0];
    expect(callArgs?.to).toBe('test-send-verification@example.com');
    expect(callArgs?.subject).toContain('Verify');
    expect(callArgs?.html).toContain('Verify Email Address');
    expect(callArgs?.html).toContain(verificationUrl);
    
    // Check that token was generated
    const updatedUser = await db.query.users.findFirst({
      where: eq(users.id, user.id),
    });
    
    expect(updatedUser?.emailVerificationToken).toBeTruthy();
  });
  
  it('should not verify email with expired token', async () => {
    // Create a test user
    const user = await createTestUser('test-expired-token@example.com');
    
    // Generate verification token
    const token = await emailVerificationService.generateVerificationToken(user.id);
    expect(token).toBeTruthy();
    
    // Set token as expired (1 hour in the past)
    const expiredDate = new Date();
    expiredDate.setHours(expiredDate.getHours() - 1);
    
    await db.update(users)
      .set({
        emailVerificationTokenExpiresAt: expiredDate,
      })
      .where(eq(users.id, user.id));
    
    // Try to verify with expired token
    const result = await emailVerificationService.verifyEmail(token || '');
    
    // Check that verification failed
    expect(result).toBe(false);
    
    // Check that user is still not verified
    const updatedUser = await db.query.users.findFirst({
      where: eq(users.id, user.id),
    });
    
    expect(updatedUser?.emailVerified).toBe(false);
  });
  
  it('should resend verification email', async () => {
    // Spy on the sendEmail function
    const sendEmailSpy = mock(() => Promise.resolve(true));
    mock.module('../utils/email', () => ({
      sendEmail: sendEmailSpy
    }));
    
    // Create a test user
    const user = await createTestUser('test-resend@example.com');
    
    // Generate initial token
    const initialToken = await emailVerificationService.generateVerificationToken(user.id);
    expect(initialToken).toBeTruthy();
    
    // Resend verification email
    const verificationUrl = 'https://example.com/verify';
    const result = await emailVerificationService.resendVerificationEmail(user.id, verificationUrl);
    
    // Check that email was sent
    expect(result).toBe(true);
    
    // Check that sendEmail was called
    expect(sendEmailSpy).toHaveBeenCalled();
    
    // Check that a new token was generated (different from initial)
    const updatedUser = await db.query.users.findFirst({
      where: eq(users.id, user.id),
    });
    
    expect(updatedUser?.emailVerificationToken).toBeTruthy();
    expect(updatedUser?.emailVerificationToken).not.toBe(initialToken);
  });
  
  it('should handle errors when user does not exist', async () => {
    // Try to generate token for non-existent user
    const token = await emailVerificationService.generateVerificationToken(9999);
    expect(token).toBeNull();
    
    // Try to send verification email to non-existent user
    const result = await emailVerificationService.sendVerificationEmail(9999, 'https://example.com/verify');
    expect(result).toBe(false);
    
    // Try to check verification status for non-existent user
    const isVerified = await emailVerificationService.isEmailVerified(9999);
    expect(isVerified).toBe(false);
  });
}); 