#!/usr/bin/env bun
/// <reference types="bun-types" />

import { logger } from '../src/utils/observability';

async function main() {
  logger.info('Generating migration...');
  
  try {
    // Run drizzle-kit generate command using Bun.spawn
    const proc = Bun.spawn(["bunx", "drizzle-kit", "generate"], {
      stdout: "inherit",
      stderr: "inherit",
      env: process.env
    });
    
    const exitCode = await proc.exited;
    
    if (exitCode === 0) {
      logger.info('Migration generated successfully!');
    } else {
      logger.error(`Migration generation failed with code ${exitCode}`);
      throw new Error(`Process exited with code ${exitCode}`);
    }
  } catch (error) {
    logger.error('Error generating migration:', { error });
    process.exit(1);
  }
}

main().catch((error) => {
  logger.error('Failed to generate migration:', { error });
  process.exit(1);
});