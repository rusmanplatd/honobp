import { hash, compare } from 'bcrypt';
import { db } from '../db';
import { users, passwordResetTokens } from '../db/schema';
import { eq, and, gt } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { sendEmail } from '../utils/email';
import { isPasswordBreached, calculatePasswordEntropy } from '../utils/passwordSecurity';

// Default password policy
const DEFAULT_PASSWORD_POLICY = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  maxAge: 90, // days
  preventReuse: 5, // previous passwords
  lockoutThreshold: 5, // attempts
  lockoutDuration: 15, // minutes
  checkBreachedPasswords: true, // Check for breached passwords
  minEntropy: 50, // Minimum password entropy (bits)
};

export class PasswordService {
  private policy: typeof DEFAULT_PASSWORD_POLICY;
  
  constructor(customPolicy?: Partial<typeof DEFAULT_PASSWORD_POLICY>) {
    this.policy = { ...DEFAULT_PASSWORD_POLICY, ...customPolicy };
  }
  
  /**
   * Validate a password against the policy
   */
  async validatePassword(password: string): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];
    
    // Check minimum length
    if (password.length < this.policy.minLength) {
      errors.push(`Password must be at least ${this.policy.minLength} characters long`);
    }
    
    // Check for uppercase letters
    if (this.policy.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    
    // Check for lowercase letters
    if (this.policy.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    
    // Check for numbers
    if (this.policy.requireNumbers && !/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    
    // Check for special characters
    if (this.policy.requireSpecialChars && !/[^A-Za-z0-9]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }
    
    // Check password entropy
    if (this.policy.minEntropy > 0) {
      const entropy = calculatePasswordEntropy(password);
      if (entropy < this.policy.minEntropy) {
        errors.push(`Password is not complex enough. Try using a longer password with a mix of character types.`);
      }
    }
    
    // Check if password has been breached
    if (this.policy.checkBreachedPasswords) {
      try {
        const isBreached = await isPasswordBreached(password);
        if (isBreached) {
          errors.push('This password has been found in a data breach. Please choose a different password.');
        }
      } catch (error) {
        logger.error('Error checking password breach status', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        // Don't fail validation if the breach check fails
      }
    }
    
    return {
      valid: errors.length === 0,
      errors,
    };
  }
  
  /**
   * Hash a password
   */
  async hashPassword(password: string): Promise<string> {
    return hash(password, 12);
  }
  
  /**
   * Verify a password
   */
  async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return compare(password, hashedPassword);
  }
  
  /**
   * Check if password needs to be changed
   */
  async isPasswordChangeRequired(userId: number): Promise<boolean> {
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: {
        passwordChangedAt: true,
        passwordResetRequired: true,
      },
    });
    
    if (!user) {
      return false;
    }
    
    // Check if password reset is explicitly required
    if (user.passwordResetRequired) {
      return true;
    }
    
    // Check password age if maxAge is set
    if (this.policy.maxAge > 0 && user.passwordChangedAt) {
      const maxAgeDate = new Date();
      maxAgeDate.setDate(maxAgeDate.getDate() - this.policy.maxAge);
      
      if (user.passwordChangedAt < maxAgeDate) {
        return true;
      }
    }
    
    return false;
  }
  
  /**
   * Record a failed login attempt
   */
  async recordFailedLoginAttempt(email: string, ipAddress?: string): Promise<{ locked: boolean; attemptsLeft: number }> {
    try {
      // Find user by email
      const user = await db.query.users.findFirst({
        where: eq(users.email, email),
      });
      
      if (!user) {
        // Return fake response to prevent user enumeration
        return { locked: false, attemptsLeft: this.policy.lockoutThreshold - 1 };
      }
      
      // Check if account is already locked
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        return { locked: true, attemptsLeft: 0 };
      }
      
      // Increment failed attempts
      const failedAttempts = (user.failedLoginAttempts || 0) + 1;
      const updateData: any = {
        failedLoginAttempts: failedAttempts,
        lastFailedLoginAt: new Date(),
      };
      
      // Lock account if threshold reached
      let locked = false;
      if (failedAttempts >= this.policy.lockoutThreshold) {
        const lockoutTime = new Date();
        lockoutTime.setMinutes(lockoutTime.getMinutes() + this.policy.lockoutDuration);
        updateData.lockedUntil = lockoutTime;
        locked = true;
      }
      
      // Update user record
      await db.update(users)
        .set(updateData)
        .where(eq(users.id, user.id));
      
      return {
        locked,
        attemptsLeft: Math.max(0, this.policy.lockoutThreshold - failedAttempts),
      };
    } catch (error) {
      logger.error('Error recording failed login attempt', {
        error: error instanceof Error ? error.message : 'Unknown error',
        email,
      });
      
      // Return default response
      return { locked: false, attemptsLeft: this.policy.lockoutThreshold - 1 };
    }
  }
  
  /**
   * Reset failed login attempts
   */
  async resetFailedLoginAttempts(userId: number): Promise<void> {
    try {
      await db.update(users)
        .set({
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, userId));
    } catch (error) {
      logger.error('Error resetting failed login attempts', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
    }
  }
  
  /**
   * Check if account is locked
   */
  async isAccountLocked(userId: number): Promise<boolean> {
    try {
      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
          lockedUntil: true,
        },
      });
      
      if (!user || !user.lockedUntil) {
        return false;
      }
      
      return user.lockedUntil > new Date();
    } catch (error) {
      logger.error('Error checking account lock status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      // Default to locked for safety
      return true;
    }
  }
  
  /**
   * Create a password reset token
   */
  async createPasswordResetToken(email: string): Promise<string | null> {
    try {
      // Find user by email
      const user = await db.query.users.findFirst({
        where: eq(users.email, email),
      });
      
      if (!user) {
        // Don't reveal that the user doesn't exist
        return null;
      }
      
      // Generate a secure token
      const token = nanoid(32);
      
      // Set expiration (24 hours)
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);
      
      // Delete any existing tokens for this user
      await db.delete(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, user.id));
      
      // Create a new token
      await db.insert(passwordResetTokens)
        .values({
          userId: user.id,
          token,
          expiresAt,
        });
      
      return token;
    } catch (error) {
      logger.error('Error creating password reset token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        email,
      });
      
      return null;
    }
  }
  
  /**
   * Verify a password reset token
   */
  async verifyPasswordResetToken(token: string): Promise<number | null> {
    try {
      // Find token
      const resetToken = await db.query.passwordResetTokens.findFirst({
        where: and(
          eq(passwordResetTokens.token, token),
          gt(passwordResetTokens.expiresAt, new Date())
        ),
      });
      
      if (!resetToken) {
        return null;
      }
      
      return resetToken.userId;
    } catch (error) {
      logger.error('Error verifying password reset token', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      
      return null;
    }
  }
  
  /**
   * Reset password with token
   */
  async resetPasswordWithToken(token: string, newPassword: string): Promise<boolean> {
    try {
      // Verify token
      const userId = await this.verifyPasswordResetToken(token);
      
      if (!userId) {
        return false;
      }
      
      // Validate new password
      const validation = await this.validatePassword(newPassword);
      if (!validation.valid) {
        return false;
      }
      
      // Hash new password
      const hashedPassword = await this.hashPassword(newPassword);
      
      // Update user password
      await db.update(users)
        .set({
          password: hashedPassword,
          passwordChangedAt: new Date(),
          passwordResetRequired: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, userId));
      
      // Delete the used token
      await db.delete(passwordResetTokens)
        .where(eq(passwordResetTokens.token, token));
      
      return true;
    } catch (error) {
      logger.error('Error resetting password with token', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      
      return false;
    }
  }
  
  /**
   * Send password reset email
   */
  async sendPasswordResetEmail(email: string, resetUrl: string): Promise<boolean> {
    try {
      // Create reset token
      const token = await this.createPasswordResetToken(email);
      
      if (!token) {
        return false;
      }
      
      // Construct reset URL with token
      const fullResetUrl = `${resetUrl}?token=${token}`;
      
      // Send email
      await sendEmail({
        to: email,
        subject: 'Password Reset Request',
        text: `You requested a password reset. Please click the following link to reset your password: ${fullResetUrl}`,
        html: `
          <p>You requested a password reset.</p>
          <p>Please click the following link to reset your password:</p>
          <p><a href="${fullResetUrl}">Reset Password</a></p>
          <p>This link will expire in 24 hours.</p>
          <p>If you did not request a password reset, please ignore this email.</p>
        `,
      });
      
      return true;
    } catch (error) {
      logger.error('Error sending password reset email', {
        error: error instanceof Error ? error.message : 'Unknown error',
        email,
      });
      
      return false;
    }
  }
  
  /**
   * Change password
   */
  async changePassword(userId: number, currentPassword: string, newPassword: string): Promise<{ success: boolean; message?: string }> {
    try {
      // Get user
      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
      });
      
      if (!user || !user.password) {
        return { success: false, message: 'User not found' };
      }
      
      // Verify current password
      const isValid = await this.verifyPassword(currentPassword, user.password);
      if (!isValid) {
        return { success: false, message: 'Current password is incorrect' };
      }
      
      // Validate new password
      const validation = await this.validatePassword(newPassword);
      if (!validation.valid) {
        return { success: false, message: validation.errors.join('. ') };
      }
      
      // Hash new password
      const hashedPassword = await this.hashPassword(newPassword);
      
      // Update user password
      await db.update(users)
        .set({
          password: hashedPassword,
          passwordChangedAt: new Date(),
          passwordResetRequired: false,
        })
        .where(eq(users.id, userId));
      
      return { success: true };
    } catch (error) {
      logger.error('Error changing password', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return { success: false, message: 'Failed to change password' };
    }
  }
  
  /**
   * Require password reset for a user
   */
  async requirePasswordReset(userId: number): Promise<boolean> {
    try {
      await db.update(users)
        .set({
          passwordResetRequired: true,
        })
        .where(eq(users.id, userId));
      
      return true;
    } catch (error) {
      logger.error('Error requiring password reset', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return false;
    }
  }
} 