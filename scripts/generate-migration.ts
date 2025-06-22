import { spawn } from 'node:child_process';
import { logger } from '../src/utils/observability';

/**
 * Generate a new Drizzle migration
 */
async function generateMigration(): Promise<void> {
  try {
    logger.info('Generating new Drizzle migration...');
    
    // Run drizzle-kit generate command
    const child = spawn('bunx', ['drizzle-kit', 'generate:pg'], {
      stdio: 'inherit',
      shell: true,
    });
    
    // Wait for the process to complete
    await new Promise<void>((resolve, reject) => {
      child.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Process exited with code ${code}`));
        }
      });
      
      child.on('error', (err) => {
        reject(err);
      });
    });
    
    logger.info('Migration generated successfully');
  } catch (error) {
    logger.error('Error generating migration', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw error;
  }
}

// Run the function if this file is executed directly
if (require.main === module) {
  generateMigration()
    .then(() => {
      logger.info('Migration generation completed');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration generation failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      process.exit(1);
    });
}