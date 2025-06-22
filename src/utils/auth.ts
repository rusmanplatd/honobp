import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env';
import type { User } from '../db/schema';

// Hash a password
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 10;
  return bcrypt.hash(password, saltRounds);
}

// Compare password with hash
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Generate JWT token
export function generateToken(user: { id: number, email: string }): string {
  return jwt.sign(
    { 
      id: user.id,
      email: user.email 
    },
    config.jwt.secret as jwt.Secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

// Verify JWT token
export function verifyToken(token: string): jwt.JwtPayload {
  try {
    return jwt.verify(token, config.jwt.secret as jwt.Secret) as jwt.JwtPayload;
  } catch (error) {
    throw new Error('Invalid or expired token');
  }
}

// Extract token from authorization header
export function extractTokenFromHeader(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  
  return authHeader.substring(7); // Remove 'Bearer ' prefix
} 