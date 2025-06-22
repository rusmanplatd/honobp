import { config } from 'dotenv';
import { z } from 'zod';

// Load environment variables from .env file
config();

// Define environment schema
const envSchema = z.object({
  // Server
  PORT: z.string().default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_NAME: z.string().default('Hono BP'),
  APP_URL: z.string().default('http://localhost:3000'),
  AUTO_RUN_MIGRATIONS: z.string().default('false'),
  
  // Database
  DATABASE_URL: z.string(),
  
  // JWT
  JWT_SECRET: z.string(),
  JWT_EXPIRES_IN: z.string().default('1d'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  JWT_ISSUER: z.string().default('hono-bp'),
  JWT_AUDIENCE: z.string().default('hono-bp'),
  
  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),
  
  // Cache
  CACHE_ENABLED: z.string().default('true').transform(val => val === 'true'),
  CACHE_TTL: z.string().default('300'), // 5 minutes default TTL
  CACHE_PREFIX: z.string().default('honobp:'),
  
  // File Storage
  FILE_STORAGE_PATH: z.string().default('./uploads'),
  FILE_MAX_SIZE: z.string().default('10485760'), // 10MB default max file size
  FILE_ALLOWED_TYPES: z.string().default('*'), // * means all types allowed
  FILE_DEDUPLICATE: z.string().default('true').transform(val => val === 'true'),
  FILE_STORAGE_TYPE: z.enum(['local', 's3']).default('local'),
  FILE_S3_BUCKET: z.string().optional(),
  FILE_S3_REGION: z.string().optional(),
  FILE_S3_ACCESS_KEY: z.string().optional(),
  FILE_S3_SECRET_KEY: z.string().optional(),
  FILE_S3_ENDPOINT: z.string().optional(),
  
  // CORS
  CORS_ORIGIN: z.string().default('*'),
  
  // Cookie
  COOKIE_SECRET: z.string().default('cookie-secret'),
  COOKIE_SECURE: z.string().default('false').transform(val => val === 'true'),
  COOKIE_DOMAIN: z.string().optional(),
  
  // Logging
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOG_COLORS: z.string().default('true').transform(val => val === 'true'),
  
  // LGTM Stack - Observability
  // Loki (Logging)
  LOKI_URL: z.string().optional(),
  
  // Metrics
  METRICS_PORT: z.string().default('9091'),
  METRICS_ENABLED: z.string().default('false').transform(val => val === 'true'),
  METRICS_EXPORTER: z.enum(['prometheus', 'mimir']).default('prometheus'),
  METRICS_ENDPOINT: z.string().optional(),
  
  // Tracing
  TRACING_ENABLED: z.string().default('false').transform(val => val === 'true'),
  TRACING_EXPORTER: z.enum(['console', 'jaeger', 'zipkin', 'otlp']).default('console'),
  TRACING_ENDPOINT: z.string().optional(),
  TRACING_SERVICE_NAME: z.string().default('honobp'),
  TRACING_SERVICE_VERSION: z.string().default('1.0.0'),
  
  // Health check
  HEALTH_CHECK_ENABLED: z.string().default('true').transform(val => val === 'true'),
  
  // Rate limiting
  API_RATE_LIMIT_WINDOW_MS: z.string().default('60000'), // 1 minute
  API_RATE_LIMIT_MAX: z.string().default('100'), // 100 requests per minute
  API_RATE_LIMIT_BLOCK_THRESHOLD: z.string().default('0'), // 0 means disabled
  API_RATE_LIMIT_BLOCK_DURATION: z.string().default('3600000'), // 1 hour
  
  AUTH_RATE_LIMIT_WINDOW_MS: z.string().default('300000'), // 5 minutes
  AUTH_RATE_LIMIT_MAX: z.string().default('10'), // 10 requests per 5 minutes
  AUTH_RATE_LIMIT_BLOCK_THRESHOLD: z.string().default('20'), // Block after 20 attempts
  AUTH_RATE_LIMIT_BLOCK_DURATION: z.string().default('3600000'), // 1 hour
  
  // Permission cache
  PERMISSION_CACHE_TTL: z.string().default('3600'), // 1 hour
  
  // Multi-tenancy
  MULTI_TENANCY_ENABLED: z.string().default('false').transform(val => val === 'true'),
  DEFAULT_TENANT_DOMAIN: z.string().default('localhost'),
  
  // SSO
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  
  // MFA
  MFA_ISSUER: z.string().default('Hono BP'),
  
  // Email
  SMTP_HOST: z.string().default('smtp.example.com'),
  SMTP_PORT: z.string().default('587'),
  SMTP_SECURE: z.string().default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default('noreply@example.com'),
  
  // Password policy
  PASSWORD_MIN_LENGTH: z.string().default('8'),
  PASSWORD_REQUIRE_UPPERCASE: z.string().default('true'),
  PASSWORD_REQUIRE_LOWERCASE: z.string().default('true'),
  PASSWORD_REQUIRE_NUMBERS: z.string().default('true'),
  PASSWORD_REQUIRE_SPECIAL: z.string().default('true'),
  PASSWORD_MAX_AGE: z.string().default('90'), // days
  PASSWORD_PREVENT_REUSE: z.string().default('5'), // previous passwords
  PASSWORD_LOCKOUT_THRESHOLD: z.string().default('5'), // attempts
  PASSWORD_LOCKOUT_DURATION: z.string().default('15'), // minutes
  PASSWORD_CHECK_BREACHED: z.string().default('true'),
  PASSWORD_MIN_ENTROPY: z.string().default('50'),
  
  // Email verification
  REQUIRE_EMAIL_VERIFICATION: z.string().default('false'),
  EMAIL_VERIFICATION_EXPIRY: z.string().default('24h'),
  
  // MFA settings
  MFA_ENABLED: z.string().default('true'),
  MFA_METHODS: z.string().default('totp,sms,webauthn'),
  MFA_REQUIRED: z.string().default('false'),
  MFA_REMEMBER_DEVICE_DAYS: z.string().default('30'),
  MFA_RISK_THRESHOLD: z.string().default('50'),

  // SMS settings
  SMS_PROVIDER: z.string().default('test'), // 'none', 'twilio', 'test'
  SMS_FROM: z.string().default(''),
  SMS_TWILIO_ACCOUNT_SID: z.string().default(''),
  SMS_TWILIO_AUTH_TOKEN: z.string().default(''),
  
  // Push Notification Settings
  // Firebase Cloud Messaging (Android)
  FIREBASE_SERVER_KEY: z.string().optional(),
  
  // Apple Push Notification Service (iOS)
  APNS_KEY_ID: z.string().optional(),
  APNS_TEAM_ID: z.string().optional(),
  APNS_KEY_FILE: z.string().optional(),
  APNS_PRODUCTION: z.string().transform(val => val === 'true').optional(),
  APNS_BUNDLE_ID: z.string().optional(),
  
  // Web Push
  WEB_PUSH_PUBLIC_KEY: z.string().optional(),
  WEB_PUSH_PRIVATE_KEY: z.string().optional(),
});

// Parse and validate environment variables
export const env = envSchema.parse(process.env);

// Type for environment variables
export type Env = z.infer<typeof envSchema>;

// Export default environment
export default env; 