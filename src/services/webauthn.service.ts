import { db } from '../db';
import { webauthnCredentials, webauthnChallenges } from '../db/schema';
import { eq, and, desc, sql } from 'drizzle-orm';
import { env } from '../config/env';
import { nanoid } from 'nanoid';
import { logger } from '../utils/observability';

// WebAuthn types
export interface PublicKeyCredentialCreationOptions {
  challenge: ArrayBuffer;
  rp: {
    name: string;
    id: string;
  };
  user: {
    id: ArrayBuffer;
    name: string;
    displayName: string;
  };
  pubKeyCredParams: {
    type: string;
    alg: number;
  }[];
  timeout?: number;
  excludeCredentials?: {
    id: ArrayBuffer;
    type: string;
    transports?: string[];
  }[];
  authenticatorSelection?: {
    authenticatorAttachment?: string;
    requireResidentKey?: boolean;
    residentKey?: string;
    userVerification?: string;
  };
  attestation?: string;
  extensions?: Record<string, any>;
}

export interface PublicKeyCredentialRequestOptions {
  challenge: ArrayBuffer;
  timeout?: number;
  rpId?: string;
  allowCredentials?: {
    id: ArrayBuffer;
    type: string;
    transports?: string[];
  }[];
  userVerification?: string;
  extensions?: Record<string, any>;
}

export interface WebAuthnCredential {
  id: number;
  userId: number;
  credentialId: string;
  publicKey: string;
  counter: number;
  name: string;
  transports?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WebAuthnChallenge {
  id: number;
  userId: number | null;
  challenge: string;
  expiresAt: Date;
  createdAt: Date;
}

export class WebAuthnService {
  private readonly rpName = env.APP_NAME;
  private readonly rpId = new URL(env.APP_URL).hostname;
  private readonly origin = env.APP_URL;
  private readonly challengeTimeout = 5 * 60 * 1000; // 5 minutes
  
  /**
   * Generate registration options for a user
   */
  async generateRegistrationOptions(
    userId: number,
    username: string,
    displayName: string,
    options: {
      authenticatorAttachment?: 'platform' | 'cross-platform';
      userVerification?: 'required' | 'preferred' | 'discouraged';
      residentKey?: 'required' | 'preferred' | 'discouraged';
    } = {}
  ): Promise<PublicKeyCredentialCreationOptions> {
    try {
      // Get existing credentials for this user to exclude them
      const existingCredentials = await this.getUserCredentials(userId);
      
      // Generate a new challenge
      const challenge = await this.generateChallenge(userId);
      
      // Convert challenge to ArrayBuffer
      const challengeBuffer = this.base64ToArrayBuffer(challenge);
      
      // Convert user ID to ArrayBuffer
      const userIdBuffer = this.stringToArrayBuffer(userId.toString());
      
      // Create registration options
      const registrationOptions: PublicKeyCredentialCreationOptions = {
        challenge: challengeBuffer,
        rp: {
          name: this.rpName,
          id: this.rpId,
        },
        user: {
          id: userIdBuffer,
          name: username,
          displayName: displayName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        timeout: this.challengeTimeout,
        excludeCredentials: existingCredentials.map(cred => ({
          id: this.base64ToArrayBuffer(cred.credentialId),
          type: 'public-key',
          transports: cred.transports || ['usb', 'ble', 'nfc', 'internal'],
        })),
        authenticatorSelection: {
          authenticatorAttachment: options.authenticatorAttachment,
          requireResidentKey: options.residentKey === 'required',
          residentKey: options.residentKey || 'preferred',
          userVerification: options.userVerification || 'preferred',
        },
        attestation: 'none',
      };
      
      return registrationOptions;
    } catch (error) {
      logger.error('Error generating WebAuthn registration options', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        username
      });
      throw error;
    }
  }
  
  /**
   * Verify registration response and store credential
   */
  async verifyRegistration(
    userId: number,
    credentialName: string,
    credential: {
      id: string;
      rawId: string;
      type: string;
      response: {
        clientDataJSON: string;
        attestationObject: string;
        transports?: string[];
      };
    }
  ): Promise<WebAuthnCredential> {
    try {
      // Verify challenge
      const clientData = JSON.parse(
        Buffer.from(credential.response.clientDataJSON, 'base64').toString('utf-8')
      );
      
      // Get stored challenge
      const challenge = await this.getLatestChallenge(userId);
      
      if (!challenge) {
        throw new Error('No challenge found for this user');
      }
      
      // Verify challenge expiration
      if (new Date() > challenge.expiresAt) {
        throw new Error('Challenge has expired');
      }
      
      // Verify challenge matches
      if (clientData.challenge !== challenge.challenge) {
        throw new Error('Challenge does not match');
      }
      
      // Verify origin
      if (clientData.origin !== this.origin) {
        throw new Error('Origin does not match');
      }
      
      // Verify type
      if (clientData.type !== 'webauthn.create') {
        throw new Error('Type does not match');
      }
      
      // Store credential
      const credentialId = credential.id;
      const publicKey = credential.response.attestationObject;
      const transports = credential.response.transports || ['usb', 'ble', 'nfc', 'internal'];
      
      // Check if credential already exists
      const existingCredential = await db.query.webauthnCredentials.findFirst({
        where: eq(webauthnCredentials.credentialId, credentialId),
      });
      
      if (existingCredential) {
        throw new Error('Credential already exists');
      }
      
      // Insert new credential
      const [newCredential] = await db.insert(webauthnCredentials).values({
        userId,
        credentialId,
        publicKey,
        counter: 0,
        name: credentialName,
        transports: JSON.stringify(transports),
        createdAt: new Date(),
        updatedAt: new Date(),
      }).returning();
      
      // Delete the challenge
      await db.delete(webauthnChallenges).where(eq(webauthnChallenges.id, challenge.id));
      
      // Return the credential with parsed transports
      return {
        ...newCredential,
        transports,
      } as WebAuthnCredential;
    } catch (error) {
      logger.error('Error verifying WebAuthn registration', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        credentialName
      });
      throw error;
    }
  }
  
  /**
   * Generate authentication options for a user
   */
  async generateAuthenticationOptions(
    userId?: number,
    options: {
      userVerification?: 'required' | 'preferred' | 'discouraged';
    } = {}
  ): Promise<PublicKeyCredentialRequestOptions> {
    try {
      // Generate a new challenge
      const challenge = await this.generateChallenge(userId || null);
      
      // Convert challenge to ArrayBuffer
      const challengeBuffer = this.base64ToArrayBuffer(challenge);
      
      // Get credentials for this user if userId is provided
      let allowCredentials: { id: ArrayBuffer; type: string; transports?: string[] }[] | undefined;
      
      if (userId) {
        const credentials = await this.getUserCredentials(userId);
        
        if (credentials.length > 0) {
          allowCredentials = credentials.map(cred => ({
            id: this.base64ToArrayBuffer(cred.credentialId),
            type: 'public-key',
            transports: cred.transports || ['usb', 'ble', 'nfc', 'internal'],
          }));
        }
      }
      
      // Create authentication options
      const authenticationOptions: PublicKeyCredentialRequestOptions = {
        challenge: challengeBuffer,
        timeout: this.challengeTimeout,
        rpId: this.rpId,
        allowCredentials,
        userVerification: options.userVerification || 'preferred',
      };
      
      return authenticationOptions;
    } catch (error) {
      logger.error('Error generating WebAuthn authentication options', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      throw error;
    }
  }
  
  /**
   * Verify authentication response
   */
  async verifyAuthentication(
    credential: {
      id: string;
      rawId: string;
      type: string;
      response: {
        clientDataJSON: string;
        authenticatorData: string;
        signature: string;
        userHandle?: string;
      };
    }
  ): Promise<{ userId: number; credentialId: string }> {
    try {
      // Parse client data
      const clientData = JSON.parse(
        Buffer.from(credential.response.clientDataJSON, 'base64').toString('utf-8')
      );
      
      // Verify type
      if (clientData.type !== 'webauthn.get') {
        throw new Error('Type does not match');
      }
      
      // Verify origin
      if (clientData.origin !== this.origin) {
        throw new Error('Origin does not match');
      }
      
      // Get stored challenge
      let userId: number | null = null;
      
      // If userHandle is provided, get userId from it
      if (credential.response.userHandle) {
        userId = parseInt(Buffer.from(credential.response.userHandle, 'base64').toString('utf-8'));
      }
      
      // Get the latest challenge
      const challenge = await this.getLatestChallenge(userId);
      
      if (!challenge) {
        throw new Error('No challenge found');
      }
      
      // Verify challenge expiration
      if (new Date() > challenge.expiresAt) {
        throw new Error('Challenge has expired');
      }
      
      // Verify challenge matches
      if (clientData.challenge !== challenge.challenge) {
        throw new Error('Challenge does not match');
      }
      
      // Get credential from database
      const storedCredential = await db.query.webauthnCredentials.findFirst({
        where: eq(webauthnCredentials.credentialId, credential.id),
      });
      
      if (!storedCredential) {
        throw new Error('Credential not found');
      }
      
      // Verify signature (simplified for now, in a real implementation you would verify the signature cryptographically)
      // This is a placeholder for the actual signature verification
      
      // Update counter
      await db.update(webauthnCredentials)
        .set({
          counter: storedCredential.counter + 1,
          updatedAt: new Date(),
        })
        .where(eq(webauthnCredentials.id, storedCredential.id));
      
      // Delete the challenge
      await db.delete(webauthnChallenges).where(eq(webauthnChallenges.id, challenge.id));
      
      return {
        userId: storedCredential.userId,
        credentialId: storedCredential.credentialId,
      };
    } catch (error) {
      logger.error('Error verifying WebAuthn authentication', {
        error: error instanceof Error ? error.message : 'Unknown error',
        credentialId: credential.id
      });
      throw error;
    }
  }
  
  /**
   * Get credentials for a user
   */
  async getUserCredentials(userId: number): Promise<WebAuthnCredential[]> {
    try {
      const credentials = await db.query.webauthnCredentials.findMany({
        where: eq(webauthnCredentials.userId, userId),
        orderBy: [desc(webauthnCredentials.createdAt)],
      });
      
      return credentials.map(cred => ({
        ...cred,
        transports: cred.transports ? JSON.parse(cred.transports) : undefined,
      })) as WebAuthnCredential[];
    } catch (error) {
      logger.error('Error getting user WebAuthn credentials', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      throw error;
    }
  }
  
  /**
   * Get a specific credential by ID
   */
  async getCredentialById(credentialId: string): Promise<WebAuthnCredential | null> {
    try {
      const credential = await db.query.webauthnCredentials.findFirst({
        where: eq(webauthnCredentials.credentialId, credentialId),
      });
      
      if (!credential) {
        return null;
      }
      
      return {
        ...credential,
        transports: credential.transports ? JSON.parse(credential.transports) : undefined,
      } as WebAuthnCredential;
    } catch (error) {
      logger.error('Error getting WebAuthn credential by ID', {
        error: error instanceof Error ? error.message : 'Unknown error',
        credentialId
      });
      throw error;
    }
  }
  
  /**
   * Rename a credential
   */
  async renameCredential(credentialId: string, userId: number, name: string): Promise<WebAuthnCredential | null> {
    try {
      const [updatedCredential] = await db.update(webauthnCredentials)
        .set({
          name,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(webauthnCredentials.credentialId, credentialId),
            eq(webauthnCredentials.userId, userId)
          )
        )
        .returning();
      
      if (!updatedCredential) {
        return null;
      }
      
      return {
        ...updatedCredential,
        transports: updatedCredential.transports ? JSON.parse(updatedCredential.transports) : undefined,
      } as WebAuthnCredential;
    } catch (error) {
      logger.error('Error renaming WebAuthn credential', {
        error: error instanceof Error ? error.message : 'Unknown error',
        credentialId,
        userId,
        name
      });
      throw error;
    }
  }
  
  /**
   * Delete a credential
   */
  async deleteCredential(credentialId: string, userId: number): Promise<boolean> {
    try {
      const result = await db.delete(webauthnCredentials)
        .where(
          and(
            eq(webauthnCredentials.credentialId, credentialId),
            eq(webauthnCredentials.userId, userId)
          )
        );
      
      // Check if any rows were affected
      return result.length > 0;
    } catch (error) {
      logger.error('Error deleting WebAuthn credential', {
        error: error instanceof Error ? error.message : 'Unknown error',
        credentialId,
        userId
      });
      throw error;
    }
  }
  
  /**
   * Generate a new challenge
   */
  private async generateChallenge(userId: number | null): Promise<string> {
    try {
      // Generate a random challenge
      const challenge = nanoid(32);
      
      // Calculate expiration time (5 minutes from now)
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 5);
      
      // Store the challenge
      await db.insert(webauthnChallenges).values({
        userId: userId,
        challenge,
        expiresAt,
        createdAt: new Date(),
      });
      
      return challenge;
    } catch (error) {
      logger.error('Error generating WebAuthn challenge', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      throw error;
    }
  }
  
  /**
   * Get the latest challenge for a user
   */
  private async getLatestChallenge(userId: number | null): Promise<WebAuthnChallenge | null> {
    try {
      const challenge = await db.query.webauthnChallenges.findFirst({
        where: userId !== null ? eq(webauthnChallenges.userId, userId) : sql`${webauthnChallenges.userId} IS NULL`,
        orderBy: [desc(webauthnChallenges.createdAt)],
      });
      
      return challenge || null;
    } catch (error) {
      logger.error('Error getting latest WebAuthn challenge', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      throw error;
    }
  }
  
  /**
   * Clean up expired challenges
   */
  async cleanupExpiredChallenges(): Promise<number> {
    try {
      const result = await db.delete(webauthnChallenges)
        .where(sql`${webauthnChallenges.expiresAt} < NOW()`);
      
      return result.length;
    } catch (error) {
      logger.error('Error cleaning up expired WebAuthn challenges', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }
  
  /**
   * Convert base64 string to ArrayBuffer
   */
  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = Buffer.from(base64, 'base64');
    return binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength) as ArrayBuffer;
  }
  
  /**
   * Convert string to ArrayBuffer
   */
  private stringToArrayBuffer(str: string): ArrayBuffer {
    const encoder = new TextEncoder();
    return encoder.encode(str).buffer as ArrayBuffer;
  }

  /**
   * Generate authentication options for passwordless login
   */
  async generateLoginOptions(
    email?: string,
    tenantId?: number,
    options: {
      userVerification?: 'required' | 'preferred' | 'discouraged';
    } = {}
  ): Promise<PublicKeyCredentialRequestOptions> {
    try {
      // Generate a new challenge without a specific user ID
      const challenge = await this.generateChallenge(null);
      
      // Convert challenge to ArrayBuffer
      const challengeBuffer = this.base64ToArrayBuffer(challenge);
      
      // If email is provided, try to find the user's credentials
      let allowCredentials: { id: ArrayBuffer; type: string; transports?: string[] }[] = [];
      
      if (email) {
        // Find user by email
        const user = await db.query.users.findFirst({
          where: (fields) => {
            const conditions = [eq(fields.email, email)];
            if (tenantId) {
              // Add tenant condition if provided
              conditions.push(sql`EXISTS (
                SELECT 1 FROM user_tenants 
                WHERE user_tenants.user_id = users.id 
                AND user_tenants.tenant_id = ${tenantId}
              )`);
            }
            return and(...conditions);
          },
        });
        
        if (user) {
          // Get user's credentials
          const credentials = await this.getUserCredentials(user.id);
          
          // Format credentials for the authenticator
          allowCredentials = credentials.map(cred => ({
            id: this.base64ToArrayBuffer(cred.credentialId),
            type: 'public-key',
            transports: cred.transports || ['usb', 'ble', 'nfc', 'internal'],
          }));
        }
      }
      
      // Create authentication options
      const authenticationOptions: PublicKeyCredentialRequestOptions = {
        challenge: challengeBuffer,
        timeout: this.challengeTimeout,
        rpId: this.rpId,
        userVerification: options.userVerification || 'preferred',
      };
      
      // Only include allowCredentials if we have some (otherwise it's a discoverable credential flow)
      if (allowCredentials.length > 0) {
        authenticationOptions.allowCredentials = allowCredentials;
      }
      
      return authenticationOptions;
    } catch (error) {
      logger.error('Error generating WebAuthn login options', {
        error: error instanceof Error ? error.message : 'Unknown error',
        email: email ? `${email.substring(0, 3)}...` : undefined,
      });
      throw error;
    }
  }

  /**
   * Find user by credential ID
   */
  async findUserByCredentialId(credentialId: string): Promise<number | null> {
    try {
      const credential = await db.query.webauthnCredentials.findFirst({
        where: eq(webauthnCredentials.credentialId, credentialId),
        columns: {
          userId: true,
        },
      });
      
      return credential ? credential.userId : null;
    } catch (error) {
      logger.error('Error finding user by credential ID', {
        error: error instanceof Error ? error.message : 'Unknown error',
        credentialId,
      });
      return null;
    }
  }
} 