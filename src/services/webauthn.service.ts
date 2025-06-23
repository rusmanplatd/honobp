import { db } from '../db';
import { webauthnCredentials, webauthnChallenges, users } from '../db/schema';
import { eq, and, desc, sql, isNull } from 'drizzle-orm';
import { env } from '../config/env';
import { nanoid } from 'nanoid';
import { logger } from '../utils/observability';

// WebAuthn types
export interface PublicKeyCredentialCreationOptions {
  challenge: ArrayBufferLike;
  rp: {
    name: string;
    id: string;
  };
  user: {
    id: ArrayBufferLike;
    name: string;
    displayName: string;
  };
  pubKeyCredParams: {
    type: string;
    alg: number;
  }[];
  timeout?: number;
  excludeCredentials?: {
    id: ArrayBufferLike;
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
  challenge: ArrayBufferLike;
  timeout?: number;
  rpId?: string;
  allowCredentials?: {
    id: ArrayBufferLike;
    type: string;
    transports?: string[];
  }[];
  userVerification?: string;
  extensions?: Record<string, any>;
}

export interface WebAuthnCredential {
  id: string;
  userId: string;
  credentialId: string;
  publicKey: string;
  counter: number;
  name: string;
  transports?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WebAuthnChallenge {
  id: string;
  userId: string | null;
  challenge: string;
  expiresAt: Date;
  createdAt: Date;
}

// Module level constants (previously class properties)
const rpName = env.APP_NAME;
const rpId = new URL(env.APP_URL).hostname;
const origin = env.APP_URL;
const challengeTimeout = 5 * 60 * 1000; // 5 minutes

/**
 * Generate registration options for a user
 */
export async function generateRegistrationOptions(
  userId: string,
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
    const existingCredentials = await getUserCredentials(userId);
    
    // Generate a new challenge
    const challenge = await generateChallenge(userId);
    
    // Convert challenge to ArrayBuffer
    const challengeBuffer = base64ToArrayBuffer(challenge);
    
    // Convert user ID to ArrayBuffer
    const userIdBuffer = stringToArrayBuffer(userId.toString());
    
    // Create registration options
    const registrationOptions: PublicKeyCredentialCreationOptions = {
      challenge: challengeBuffer,
      rp: {
        name: rpName,
        id: rpId,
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
      timeout: challengeTimeout,
      excludeCredentials: existingCredentials.map(cred => ({
        id: base64ToArrayBuffer(cred.credentialId),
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
export async function verifyRegistration(
  userId: string,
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
    const challenge = await getLatestChallenge(userId);
    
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
    if (clientData.origin !== origin) {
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
      throw new Error('Credential already registered');
    }
    
    // Insert new credential
    const [newCredential] = await db
      .insert(webauthnCredentials)
      .values({
        userId,
        credentialId,
        publicKey,
        counter: 0,
        name: credentialName,
        transports,
      })
      .returning();
    
    return newCredential as WebAuthnCredential;
  } catch (error) {
    logger.error('Error verifying WebAuthn registration', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    throw error;
  }
}

/**
 * Generate authentication options for a user
 */
export async function generateAuthenticationOptions(
  userId?: string,
  options: {
    userVerification?: 'required' | 'preferred' | 'discouraged';
  } = {}
): Promise<PublicKeyCredentialRequestOptions> {
  try {
    // Generate a new challenge
    const challenge = await generateChallenge(userId || null);
    
    // Convert challenge to ArrayBuffer
    const challengeBuffer = base64ToArrayBuffer(challenge);
    
    // Get credentials for this user if userId is provided
    let credentials: WebAuthnCredential[] = [];
    if (userId) {
      credentials = await getUserCredentials(userId);
    }
    
    // Create authentication options
    const authOptions: PublicKeyCredentialRequestOptions = {
      challenge: challengeBuffer,
      timeout: challengeTimeout,
      rpId,
      userVerification: options.userVerification || 'preferred',
    };
    
    // Add allowCredentials if we have a userId
    if (userId && credentials.length > 0) {
      authOptions.allowCredentials = credentials.map(cred => ({
        id: base64ToArrayBuffer(cred.credentialId),
        type: 'public-key',
        transports: cred.transports || ['usb', 'ble', 'nfc', 'internal'],
      }));
    }
    
    return authOptions;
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
export async function verifyAuthentication(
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
): Promise<{ userId: string; credentialId: string }> {
  try {
    // Verify challenge
    const clientData = JSON.parse(
      Buffer.from(credential.response.clientDataJSON, 'base64').toString('utf-8')
    );
    
    // Get stored credential
    const storedCredential = await getCredentialById(credential.id);
    
    if (!storedCredential) {
      throw new Error('Credential not found');
    }
    
    // Get stored challenge
    const challenge = await getLatestChallenge(storedCredential.userId);
    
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
    
    // Verify origin
    if (clientData.origin !== origin) {
      throw new Error('Origin does not match');
    }
    
    // Verify type
    if (clientData.type !== 'webauthn.get') {
      throw new Error('Type does not match');
    }
    
    // Verify signature
    try {
      const publicKey = storedCredential.publicKey;
      
      // Convert base64 strings to Uint8Array
      const authenticatorDataArray = new Uint8Array(base64ToArrayBuffer(credential.response.authenticatorData));
      
      // Hash the client data JSON
      const clientDataBuffer = base64ToArrayBuffer(credential.response.clientDataJSON);
      const clientDataHashBuffer = await crypto.subtle.digest('SHA-256', clientDataBuffer);
      const clientDataHashArray = new Uint8Array(clientDataHashBuffer);
      
      // Get the signature as Uint8Array
      const signatureArray = new Uint8Array(base64ToArrayBuffer(credential.response.signature));
      
      // Create verification data by concatenating authenticator data and client data hash
      const verificationData = new Uint8Array(authenticatorDataArray.length + clientDataHashArray.length);
      verificationData.set(authenticatorDataArray, 0);
      verificationData.set(clientDataHashArray, authenticatorDataArray.length);
      
      // Import the public key
      const publicKeyBuffer = base64ToArrayBuffer(publicKey);
      const key = await crypto.subtle.importKey(
        'spki',
        publicKeyBuffer,
        {
          name: 'ECDSA',
          namedCurve: 'P-256'
        },
        false,
        ['verify']
      );
      
      // Verify the signature
      const signatureValid = await crypto.subtle.verify(
        {
          name: 'ECDSA',
          hash: { name: 'SHA-256' },
        },
        key,
        signatureArray,
        verificationData
      );
      
      if (!signatureValid) {
        throw new Error('Invalid signature');
      }
      
      // Extract counter from authenticatorData (bytes 33-36)
      const counterBuffer = authenticatorDataArray.slice(33, 37).buffer;
      const dataView = new DataView(counterBuffer);
      const counter = dataView.getUint32(0, false);
      
      // Check that the counter is greater than the stored one
      if (counter <= storedCredential.counter && storedCredential.counter > 0) {
        throw new Error('Counter value is not greater than stored one, possible cloned credential');
      }
      
      // Update the counter
      await db.update(webauthnCredentials)
        .set({ counter, updatedAt: new Date() })
        .where(eq(webauthnCredentials.id, storedCredential.id));
    } catch (error) {
      logger.error('Error verifying signature', {
        error: error instanceof Error ? error.message : 'Unknown error',
        credentialId: credential.id
      });
      throw new Error('Signature verification failed');
    }
    
    return {
      userId: storedCredential.userId,
      credentialId: credential.id,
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
 * Get all credentials for a user
 */
export async function getUserCredentials(userId: string): Promise<WebAuthnCredential[]> {
  try {
    const credentials = await db.query.webauthnCredentials.findMany({
      where: eq(webauthnCredentials.userId, userId),
      orderBy: [desc(webauthnCredentials.createdAt)],
    });
    
    return credentials as WebAuthnCredential[];
  } catch (error) {
    logger.error('Error getting WebAuthn credentials', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    throw error;
  }
}

/**
 * Get credential by ID
 */
export async function getCredentialById(credentialId: string): Promise<WebAuthnCredential | null> {
  try {
    const credential = await db.query.webauthnCredentials.findFirst({
      where: eq(webauthnCredentials.credentialId, credentialId),
    });
    
    return credential as WebAuthnCredential | null;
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
export async function renameCredential(credentialId: string, userId: string, name: string): Promise<WebAuthnCredential | null> {
  try {
    // Check if credential exists and belongs to user
    const credential = await db.query.webauthnCredentials.findFirst({
      where: and(
        eq(webauthnCredentials.credentialId, credentialId),
        eq(webauthnCredentials.userId, userId)
      ),
    });
    
    if (!credential) {
      return null;
    }
    
    // Update credential name
    const [updatedCredential] = await db
      .update(webauthnCredentials)
      .set({
        name,
        updatedAt: new Date(),
      })
      .where(eq(webauthnCredentials.id, credential.id))
      .returning();
    
    return updatedCredential as WebAuthnCredential;
  } catch (error) {
    logger.error('Error renaming WebAuthn credential', {
      error: error instanceof Error ? error.message : 'Unknown error',
      credentialId,
      userId
    });
    throw error;
  }
}

/**
 * Delete a credential
 */
export async function deleteCredential(credentialId: string, userId: string): Promise<boolean> {
  try {
    const result = await db
      .delete(webauthnCredentials)
      .where(
        and(
          eq(webauthnCredentials.credentialId, credentialId),
          eq(webauthnCredentials.userId, userId)
        )
      );
    
    // Check if any rows were affected
    return (result as any).rowCount > 0;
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
async function generateChallenge(userId: string | null): Promise<string> {
  try {
    // Generate a random challenge
    const challenge = nanoid(64);
    
    // Store the challenge in the database
    await db.insert(webauthnChallenges)
      .values({
        userId,
        challenge,
        expiresAt: new Date(Date.now() + challengeTimeout),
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
async function getLatestChallenge(userId: string | null): Promise<WebAuthnChallenge | null> {
  try {
    const challenge = await db.query.webauthnChallenges.findFirst({
      where: userId ? eq(webauthnChallenges.userId, userId) : isNull(webauthnChallenges.userId),
      orderBy: [desc(webauthnChallenges.createdAt)],
    });
    
    return challenge as WebAuthnChallenge | null;
  } catch (error) {
    logger.error('Error getting latest WebAuthn challenge', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return null;
  }
}

/**
 * Clean up expired challenges
 */
export async function cleanupExpiredChallenges(): Promise<number> {
  try {
    const result = await db
      .delete(webauthnChallenges)
      .where(
        sql`${webauthnChallenges.expiresAt} < NOW()`
      );
    
    return (result as any).rowCount;
  } catch (error) {
    logger.error('Error cleaning up expired WebAuthn challenges', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Convert base64 string to ArrayBuffer
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  // Use Buffer for more reliable conversion in Node.js/Bun environment
  const binary = Buffer.from(base64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  // Create a proper ArrayBuffer that is compatible with WebCrypto API
  const buffer = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    view[i] = binary[i];
  }
  return buffer;
}

/**
 * Convert string to ArrayBuffer
 */
function stringToArrayBuffer(str: string): ArrayBuffer {
  const encoder = new TextEncoder();
  const encoded = encoder.encode(str);
  return encoded.buffer;
}

/**
 * Generate login options for WebAuthn authentication
 */
export async function generateLoginOptions(
  email?: string,
  tenantId?: string,
  options: {
    userVerification?: 'required' | 'preferred' | 'discouraged';
  } = {}
): Promise<PublicKeyCredentialRequestOptions> {
  try {
    // Generate a new challenge without a user ID
    const challenge = await generateChallenge(null);
    
    // Convert challenge to ArrayBuffer
    const challengeBuffer = base64ToArrayBuffer(challenge);
    
    // Create authentication options
    const authOptions: PublicKeyCredentialRequestOptions = {
      challenge: challengeBuffer,
      timeout: challengeTimeout,
      rpId,
      userVerification: options.userVerification || 'preferred',
    };
    
    // If email is provided, try to find the user and their credentials
    if (email) {
      // Find user by email
      const user = await db.query.users.findFirst({
        where: eq(users.email, email),
      });
      
      if (user) {
        // Get user's credentials
        const credentials = await getUserCredentials(user.id);
        
        if (credentials.length > 0) {
          authOptions.allowCredentials = credentials.map(cred => ({
            id: base64ToArrayBuffer(cred.credentialId),
            type: 'public-key',
            transports: cred.transports || ['usb', 'ble', 'nfc', 'internal'],
          }));
        }
      }
    }
    
    return authOptions;
  } catch (error) {
    logger.error('Error generating WebAuthn login options', {
      error: error instanceof Error ? error.message : 'Unknown error',
      email
    });
    throw error;
  }
}

/**
 * Find a user by credential ID
 */
export async function findUserByCredentialId(credentialId: string): Promise<string | null> {
  try {
    const credential = await db.query.webauthnCredentials.findFirst({
      where: eq(webauthnCredentials.credentialId, credentialId),
    });
    
    return credential ? credential.userId : null;
  } catch (error) {
    logger.error('Error finding user by credential ID', {
      error: error instanceof Error ? error.message : 'Unknown error',
      credentialId
    });
    return null;
  }
} 