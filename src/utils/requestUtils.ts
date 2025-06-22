import type { Context } from 'hono';
import { UserService } from '../services/user.service';

const userService = new UserService();

/**
 * Get client IP address from request
 * Handles various proxy headers and falls back to direct connection IP
 */
export function getClientIp(c: Context): string | undefined {
  // Check for proxy headers in order of reliability
  const forwardedFor = c.req.header('x-forwarded-for');
  if (forwardedFor) {
    // Get the first IP in the list (client IP)
    return forwardedFor.split(',')[0]?.trim();
  }
  
  // Check other common headers
  const realIp = c.req.header('x-real-ip');
  if (realIp) {
    return realIp;
  }
  
  // Try to get from connection info if available
  // Note: This may not be available in all environments
  const ip = c.req.raw.headers.get('x-real-ip') || 
             c.req.raw.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  
  return ip || undefined;
}

/**
 * Get user agent from request
 */
export function getUserAgent(c: Context): string | undefined {
  return c.req.header('user-agent');
}

/**
 * Get request origin
 */
export function getOrigin(c: Context): string | undefined {
  return c.req.header('origin');
}

/**
 * Get request referer
 */
export function getReferer(c: Context): string | undefined {
  return c.req.header('referer');
}

/**
 * Get request method
 */
export function getMethod(c: Context): string {
  return c.req.method;
}

/**
 * Get request path
 */
export function getPath(c: Context): string {
  return c.req.path;
}

/**
 * Get request URL
 */
export function getUrl(c: Context): string {
  return c.req.url;
}

/**
 * Check if request is HTTPS
 */
export function isSecure(c: Context): boolean {
  const proto = c.req.header('x-forwarded-proto');
  if (proto) {
    return proto === 'https';
  }
  
  // Check if URL starts with https
  return c.req.url.startsWith('https://');
}

/**
 * Get the authenticated user from the context
 * 
 * @param c Hono context
 * @returns User object or null if not authenticated
 */
export async function getUserFromContext(c: Context): Promise<any | null> {
  try {
    // Get user ID from the auth middleware
    const userId = c.get('userId');
    if (!userId) {
      return null;
    }
    
    // Get user from database
    const user = await userService.getUserById(userId);
    return user;
  } catch (error) {
    return null;
  }
} 