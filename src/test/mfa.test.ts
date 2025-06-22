import { describe, expect, it, beforeAll, afterAll, mock } from 'bun:test';
import app from '../index';
import { db } from '../db';
import { users, mfaSettings, totpDevices } from '../db/schema';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../utils/auth';
import { generateToken } from '../utils/jwt';
import * as mfaService from '../services/mfa.service';

// Mock TOTP verification to avoid actual time-based verification
mock.module('../services/mfa.service', () => ({
  ...mfaService,
  verifyTOTP: () => true,
  generateTOTPSecret: () => ({
    secret: 'TESTSECRET3456789ABCDEFGH',
    uri: 'otpauth://totp/Hono%20BP:test%40example.com?secret=TESTSECRET3456789ABCDEFGH&issuer=Hono%20BP',
    qrCode: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAABlBMVEX///8AAABVwtN+AAAA50lEQVR42uyYMRKEIAxFIcUUU+YIHIWjeBSPxtE4CkdIMUUKEhaTdbMVzHT5/AJeERGJiJmIRCJiEYlFJBGRVETYQ4qHFB9SfEjxIeUfUgZ9aBCJDSK5QaQ0iMQmkdwkUhZ5ZpGcReIsEmeROIvEWSQu8swieZZnFsnzSJxH4jwS55E4j8R5JC4KzSJlUWgWKYtCs0hZFJpFyqLQLFIWhWaRsig0i5RFoVmkLArNImVRaBYpi0KzSFkUmkXKotAsUhaFZpGyKDSLlEWhWaQsCs0iZVFoFimLQrNIWRSaRcqi0CxSFoVmkQ9ExNtHRLwtKgAAAABJRU5ErkJggg=='
  }),
  generateBackupCodes: () => ['12345678', '23456789', '34567890', '45678901', '56789012']
}));

describe('MFA System', () => {
  // Test user data
  const testUser = {
    name: 'MFA Test User',
    email: 'mfa-test@example.com',
    password: 'SecurePassword123!'
  };
  
  let userId: number;
  let userToken: string;
  
  // Setup test data
  beforeAll(async () => {
    try {
      // Create a test user
      const hashedPassword = await hashPassword(testUser.password);
      const [user] = await db.insert(users)
        .values({
          name: testUser.name,
          email: testUser.email,
          password: hashedPassword
        })
        .returning();
      
      if (user) {
        userId = user.id;
        userToken = await generateToken(userId, user.email);
      } else {
        throw new Error('Failed to create test user');
      }
    } catch (error) {
      console.error('Error setting up test data:', error);
      throw error;
    }
  });
  
  // Clean up test data
  afterAll(async () => {
    if (userId) {
      await db.delete(totpDevices).where(eq(totpDevices.userId, userId));
      await db.delete(mfaSettings).where(eq(mfaSettings.userId, userId));
      await db.delete(users).where(eq(users.id, userId));
    }
  });
  
  describe('TOTP Setup', () => {
    it('should generate a TOTP secret', async () => {
      const res = await app.request('/api/mfa/totp/setup', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${userToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(data.secret).toBeDefined();
      expect(data.uri).toBeDefined();
      expect(data.qrCode).toBeDefined();
    });
    
    it('should verify and enable TOTP', async () => {
      const res = await app.request('/api/mfa/totp/verify', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${userToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          token: '123456', // Mock verification will make this valid
          secret: 'TESTSECRET3456789ABCDEFGH',
          deviceName: 'Test Device'
        })
      });
      
      expect(res.status).toBe(200);
      
      // Check if TOTP device was created
      const device = await db.query.totpDevices.findFirst({
        where: eq(totpDevices.userId, userId)
      });
      
      expect(device).toBeDefined();
      expect(device?.name).toBe('Test Device');
      expect(device?.isVerified).toBe(true);
      
      // Check if MFA settings were updated
      const settings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId)
      });
      
      expect(settings).toBeDefined();
      expect(settings?.enabled).toBe(true);
      expect(settings?.preferredMethod).toBe('totp');
    });
  });
  
  describe('Backup Codes', () => {
    it('should generate backup codes', async () => {
      const res = await app.request('/api/mfa/backup-codes/generate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${userToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      expect(res.status).toBe(200);
      
      const data = await res.json();
      expect(Array.isArray(data.codes)).toBe(true);
      expect(data.codes.length).toBeGreaterThan(0);
      
      // Check if backup codes were stored
      const settings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId)
      });
      
      expect(settings?.backupCodes).toBeDefined();
    });
    
    it('should verify backup codes', async () => {
      // First get the backup codes
      const settings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId)
      });
      
      const backupCodes = settings?.backupCodes as string[];
      expect(backupCodes).toBeDefined();
      
      // Use a backup code to authenticate
      const res = await app.request('/api/mfa/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: testUser.email,
          backupCode: backupCodes[0]
        })
      });
      
      expect(res.status).toBe(200);
      
      // Check that the backup code is marked as used
      const updatedSettings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId)
      });
      
      const updatedBackupCodes = updatedSettings?.backupCodes as any[];
      const usedCode = updatedBackupCodes.find(code => code.code === backupCodes[0]);
      expect(usedCode).toBeDefined();
      expect(usedCode.used).toBe(true);
    });
  });
  
  describe('MFA Authentication', () => {
    it('should require MFA after login', async () => {
      // Login
      const loginRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: testUser.email,
          password: testUser.password
        })
      });
      
      expect(loginRes.status).toBe(200);
      
      const loginData = await loginRes.json();
      expect(loginData.requireMfa).toBe(true);
      expect(loginData.mfaToken).toBeDefined();
      expect(loginData.accessToken).toBeUndefined(); // No access token yet
    });
    
    it('should complete authentication with TOTP', async () => {
      // First get MFA token
      const loginRes = await app.request('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: testUser.email,
          password: testUser.password
        })
      });
      
      const { mfaToken } = await loginRes.json();
      
      // Complete MFA authentication
      const mfaRes = await app.request('/api/mfa/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          mfaToken,
          totpToken: '123456' // Mock verification will make this valid
        })
      });
      
      expect(mfaRes.status).toBe(200);
      
      const mfaData = await mfaRes.json();
      expect(mfaData.accessToken).toBeDefined();
      expect(mfaData.refreshToken).toBeDefined();
    });
  });
  
  describe('MFA Settings', () => {
    it('should disable MFA', async () => {
      const res = await app.request('/api/mfa/disable', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${userToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      expect(res.status).toBe(200);
      
      // Check if MFA settings were updated
      const settings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId)
      });
      
      expect(settings?.enabled).toBe(false);
    });
  });
}); 