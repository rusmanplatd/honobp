import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { sendEmail } from '../utils/email';
import { logger } from '../utils/observability';
import { env } from '../config/env';

export class EmailVerificationService {
  /**
   * Generate a verification token for a user
   */
  async generateVerificationToken(userId: number): Promise<string | null> {
    try {
      // Get the user
      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
      });
      
      if (!user || !user.email) {
        return null;
      }
      
      // Generate a secure token
      const token = nanoid(32);
      
      // Calculate expiration time
      const expiresAt = new Date();
      const expiryValue = parseInt(env.EMAIL_VERIFICATION_EXPIRY) || 24;
      expiresAt.setHours(expiresAt.getHours() + expiryValue);
      
      // Update user record with token
      await db.update(users)
        .set({
          emailVerificationToken: token,
          emailVerificationTokenExpiresAt: expiresAt,
        })
        .where(eq(users.id, userId));
      
      return token;
    } catch (error) {
      logger.error('Error generating email verification token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return null;
    }
  }
  
  /**
   * Send verification email to user
   */
  async sendVerificationEmail(userId: number, verificationUrl: string): Promise<boolean> {
    try {
      // Get the user
      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
      });
      
      if (!user || !user.email) {
        return false;
      }
      
      // Generate token if not already set
      let token = user.emailVerificationToken;
      
      if (!token) {
        token = await this.generateVerificationToken(userId);
        
        if (!token) {
          return false;
        }
      }
      
      // Construct verification URL with token
      const fullVerificationUrl = `${verificationUrl}?token=${token}`;
      
      // Send email
      const result = await sendEmail({
        to: user.email,
        subject: 'Verify Your Email Address',
        text: `Please verify your email address by clicking the following link: ${fullVerificationUrl}\n\nThis link will expire in ${env.EMAIL_VERIFICATION_EXPIRY} hours.`,
        html: `
          <h2>Email Verification</h2>
          <p>Please verify your email address by clicking the link below:</p>
          <p><a href="${fullVerificationUrl}">Verify Email Address</a></p>
          <p>This link will expire in ${env.EMAIL_VERIFICATION_EXPIRY} hours.</p>
          <p>If you did not create an account, please ignore this email.</p>
        `,
      });
      
      return result;
    } catch (error) {
      logger.error('Error sending verification email', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return false;
    }
  }
  
  /**
   * Verify email with token
   */
  async verifyEmail(token: string): Promise<boolean> {
    try {
      // Find user with this token
      const user = await db.query.users.findFirst({
        where: eq(users.emailVerificationToken, token),
      });
      
      if (!user) {
        return false;
      }
      
      // Check if token is expired
      if (user.emailVerificationTokenExpiresAt && user.emailVerificationTokenExpiresAt < new Date()) {
        return false;
      }
      
      // Mark email as verified
      await db.update(users)
        .set({
          emailVerified: true,
          emailVerificationToken: null,
          emailVerificationTokenExpiresAt: null,
        })
        .where(eq(users.id, user.id));
      
      return true;
    } catch (error) {
      logger.error('Error verifying email', {
        error: error instanceof Error ? error.message : 'Unknown error',
        token: token.substring(0, 8) + '...',
      });
      
      return false;
    }
  }
  
  /**
   * Check if user's email is verified
   */
  async isEmailVerified(userId: number): Promise<boolean> {
    try {
      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
          emailVerified: true,
        },
      });
      
      return user?.emailVerified || false;
    } catch (error) {
      logger.error('Error checking email verification status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return false;
    }
  }
  
  /**
   * Resend verification email
   */
  async resendVerificationEmail(userId: number, verificationUrl: string): Promise<boolean> {
    try {
      // Invalidate any existing token
      const token = await this.generateVerificationToken(userId);
      
      if (!token) {
        return false;
      }
      
      // Send new verification email
      return await this.sendVerificationEmail(userId, verificationUrl);
    } catch (error) {
      logger.error('Error resending verification email', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return false;
    }
  }
} 