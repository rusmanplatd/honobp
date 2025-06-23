import { z } from 'zod';
import { logger } from '../utils/observability';

// Define environment variable schema
const envSchema = z.object({
  // Server
  PORT: z.string().default('3000'),
  HOST: z.string().default('localhost'),
  
  // Database
  DATABASE_URL: z.string().default('postgres://postgres:postgres@localhost:5432/honobp'),
  
  // JWT
  JWT_SECRET: z.string().default('dev_secret_key_do_not_use_in_production'),
  JWT_EXPIRES_IN: z.string().default('1d'),
});

// Parse environment variables or use defaults
export const config = {
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    host: process.env.HOST || 'localhost',
  },
  database: {
    url: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/honobp',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev_secret_key_do_not_use_in_production',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },
};

// Function to validate environment variables
export function validateEnv(): void {
  try {
    envSchema.parse(process.env);
    logger.info('✅ Environment variables validated');
    
    if (process.env.NODE_ENV !== 'production' && config.jwt.secret === 'dev_secret_key_do_not_use_in_production') {
      logger.warn('⚠️  WARNING: Using default JWT secret key. This is insecure for production environments.');
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      logger.error('❌ Invalid environment variables:', { error: JSON.stringify(error.format(), null, 2) });
      process.exit(1);
    }
  }
} 