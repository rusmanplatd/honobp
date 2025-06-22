import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { env } from '../config/env';
import type { Context, Next } from 'hono';
import { logger } from '../utils/observability';

// Parse CORS origins from environment
const corsOrigins = env.CORS_ORIGIN === '*' 
  ? '*' 
  : env.CORS_ORIGIN.split(',').map(origin => origin.trim());

/**
 * Custom middleware to prevent clickjacking
 */
const clickjackingProtection = async (c: Context, next: Next) => {
  c.header('X-Frame-Options', 'DENY');
  await next();
};

/**
 * Custom middleware to add cache control headers
 */
const cacheControl = async (c: Context, next: Next) => {
  await next();
  
  // Skip for static assets that should be cached
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/docs/') || path.startsWith('/public/')) {
    return;
  }
  
  // Set no-cache headers for API responses
  if (path.startsWith('/api/')) {
    c.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    c.header('Pragma', 'no-cache');
    c.header('Expires', '0');
  }
};

/**
 * Custom middleware to add security-related response headers
 */
const additionalSecurityHeaders = async (c: Context, next: Next) => {
  // Permissions-Policy (formerly Feature-Policy)
  c.header('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()');
  
  // Referrer-Policy
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  await next();
};

/**
 * Custom middleware to validate content types
 */
const validateContentType = async (c: Context, next: Next) => {
  const contentType = c.req.header('content-type');
  
  // Only check for POST, PUT, PATCH requests with content
  if (['POST', 'PUT', 'PATCH'].includes(c.req.method) && 
      c.req.header('content-length') !== '0' && 
      !contentType) {
    c.status(415);
    return c.json({ 
      success: false, 
      message: 'Content-Type header is required' 
    });
  }
  
  await next();
};

/**
 * Custom middleware to detect and block common attack patterns
 */
const attackDetection = async (c: Context, next: Next) => {
  const url = new URL(c.req.url);
  const path = url.pathname;
  const query = url.search;
  
  // Check for common SQL injection patterns
  const sqlInjectionPatterns = [
    /(\%27)|(\')|(\-\-)|(\%23)|(#)/i,
    /((\%3D)|(=))[^\n]*((\%27)|(\')|(\-\-)|(\%3B)|(;))/i,
    /\w*((\%27)|(\'))((\%6F)|o|(\%4F))((\%72)|r|(\%52))/i,
    /exec(\s|\+)+(s|x)p\w+/i,
  ];
  
  // Check for common XSS patterns
  const xssPatterns = [
    /((\%3C)|<)((\%2F)|\/)*[a-z0-9\%]+((\%3E)|>)/i,
    /((\%3C)|<)((\%69)|i|(\%49))((\%6D)|m|(\%4D))((\%67)|g|(\%47))[^\n]+((\%3E)|>)/i,
    /((\%3C)|<)[^\n]+((\%3E)|>)/i,
  ];
  
  // Check for path traversal attempts
  const pathTraversalPatterns = [
    /\.\.\/|\.\.\\|%2e%2e%2f|%252e%252e%252f|%2e%2e\/|%252e%252e\//i,
  ];
  
  // Combine all patterns
  const allPatterns = [
    ...sqlInjectionPatterns,
    ...xssPatterns,
    ...pathTraversalPatterns,
  ];
  
  // Check URL path and query string against patterns
  const fullUrl = path + query;
  for (const pattern of allPatterns) {
    if (pattern.test(fullUrl)) {
      logger.warn('Potential attack detected', {
        path,
        query,
        pattern: pattern.toString(),
        ip: c.req.header('x-forwarded-for') || c.env?.remoteAddr,
      });
      
      c.status(403);
      return c.json({
        success: false,
        message: 'Request contains potentially malicious content',
      });
    }
  }
  
  await next();
};

/**
 * Security middleware array
 */
export const securityMiddleware = [
  // CORS middleware
  cors({
    origin: corsOrigins,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowHeaders: [
      'Content-Type', 
      'Authorization', 
      'X-API-KEY', 
      'X-Request-ID', 
      'X-Tenant-ID',
      'X-Client-Version',
      'X-Device-ID',
    ],
    exposeHeaders: [
      'Content-Length', 
      'X-Request-ID', 
      'X-Token-Expiry', 
      'X-Rate-Limit-Limit',
      'X-Rate-Limit-Remaining',
      'X-Rate-Limit-Reset',
    ],
    maxAge: 86400, // 24 hours
    credentials: true,
  }),
  
  // Secure headers middleware
  secureHeaders({
    contentSecurityPolicy: {
      baseUri: ["'self'"],
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"], // Allow inline scripts for Swagger UI
      styleSrc: ["'self'", "'unsafe-inline'"], // Allow inline styles for Swagger UI
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
      formAction: ["'self'"],
      workerSrc: ["'self'"],
      manifestSrc: ["'self'"],
    },
    xXssProtection: '1; mode=block',
    xContentTypeOptions: 'nosniff',
    xFrameOptions: 'DENY',
    strictTransportSecurity: 'max-age=15552000; includeSubDomains; preload',
    referrerPolicy: 'strict-origin-when-cross-origin',
  }),
  
  // Additional custom security middlewares
  clickjackingProtection,
  cacheControl,
  additionalSecurityHeaders,
  validateContentType,
  
  // Attack detection (only in production)
  ...(env.NODE_ENV === 'production' ? [attackDetection] : []),
]; 