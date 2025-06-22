import { createHash } from 'crypto';
import { logger } from './observability';
import { env } from '../config/env';

/**
 * Checks if a password has been compromised in known data breaches
 * using the "Have I Been Pwned" API with k-anonymity
 * 
 * @param password The password to check
 * @returns True if the password appears in breaches, false otherwise
 */
export async function isPasswordBreached(password: string): Promise<boolean> {
  try {
    // Generate SHA-1 hash of the password
    const sha1Hash = createHash('sha1')
      .update(password)
      .digest('hex')
      .toUpperCase();
    
    // Split the hash for k-anonymity (first 5 chars and the rest)
    const prefix = sha1Hash.substring(0, 5);
    const suffix = sha1Hash.substring(5);
    
    // Call the HIBP API with the prefix only
    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        'User-Agent': 'HonoBP-Auth-Service',
        'Accept': 'application/json',
      },
    });
    
    if (!response.ok) {
      logger.warn('Failed to check password breach status', {
        statusCode: response.status,
      });
      // If the API is unavailable, we should fail safe and allow the password
      return false;
    }
    
    // Get the response text (list of hash suffixes and counts)
    const responseText = await response.text();
    
    // Check if our suffix is in the response
    const lines = responseText.split('\n');
    for (const line of lines) {
      const parts = line.split(':');
      if (parts.length >= 1) {
        const hashSuffix = parts[0];
        if (hashSuffix && hashSuffix.trim() === suffix) {
          // Password has been found in a breach
          return true;
        }
      }
    }
    
    // Password not found in breaches
    return false;
  } catch (error) {
    logger.error('Error checking password breach status', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // If there's an error, we should fail safe and allow the password
    return false;
  }
}

/**
 * Check if a password meets the minimum entropy requirements
 * This provides an additional layer of security beyond basic complexity rules
 * 
 * @param password The password to check
 * @returns The estimated entropy bits
 */
export function calculatePasswordEntropy(password: string): number {
  if (!password) return 0;
  
  // Calculate character set size
  let charSetSize = 0;
  if (/[a-z]/.test(password)) charSetSize += 26;
  if (/[A-Z]/.test(password)) charSetSize += 26;
  if (/[0-9]/.test(password)) charSetSize += 10;
  if (/[^a-zA-Z0-9]/.test(password)) charSetSize += 33; // Common special chars
  
  // Shannon entropy formula: L * log2(N)
  // where L is password length and N is character set size
  const entropy = password.length * Math.log2(Math.max(charSetSize, 1));
  
  return entropy;
} 