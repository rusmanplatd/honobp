#!/usr/bin/env bun
/**
 * Build Optimization Script
 * 
 * This script optimizes the build process by:
 * 1. Cleaning up unnecessary files before build
 * 2. Optimizing assets (images, CSS, JS)
 * 3. Applying performance improvements
 * 4. Creating a production-ready build
 */

// Replace Node.js imports with Bun's native APIs
import { join } from 'path';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';
import { file, write, spawnSync } from 'bun';

// Configuration
const DIST_DIR = join(process.cwd(), 'dist');
const PUBLIC_DIR = join(process.cwd(), 'public');
const BUILD_TARGET = env.NODE_ENV === 'production' ? 'node' : 'bun';

// Clean up the dist directory
function cleanDistDirectory() {
  logger.info('Cleaning dist directory...');
  
  try {
    // Check if directory exists and remove it
    spawnSync(['rm', '-rf', DIST_DIR]);
    
    // Create fresh directory
    spawnSync(['mkdir', '-p', DIST_DIR]);
    logger.info('Dist directory cleaned');
  } catch (error) {
    logger.error('Failed to clean dist directory', { error });
  }
}

// Copy static assets
function copyStaticAssets() {
  logger.info('Copying static assets...');
  
  // Create public directory in dist
  const distPublicDir = join(DIST_DIR, 'public');
  spawnSync(['mkdir', '-p', distPublicDir]);
  
  // Copy public directory contents
  spawnSync(['cp', '-r', `${PUBLIC_DIR}/*`, distPublicDir], { shell: true });
  
  logger.info('Static assets copied');
}

// Build the application
function buildApplication() {
  logger.info(`Building application for ${BUILD_TARGET}...`);
  
  const result = spawnSync([
    'bun', 'build', 
    './start.ts', 
    '--outdir', './dist', 
    '--target', BUILD_TARGET,
    ...(env.NODE_ENV === 'production' ? ['--minify'] : [])
  ], { 
    stdio: 'inherit' 
  });
  
  if (result.exitCode !== 0) {
    logger.error('Build failed');
    process.exit(1);
  }
  
  logger.info('Application built successfully');
}

// Create package.json for production
function createProductionPackageJson() {
  if (env.NODE_ENV === 'production') {
    logger.info('Creating production package.json...');
    
    const packageJson = {
      name: 'honobp',
      version: '0.1.0',
      description: 'Hono Backend Project',
      type: 'module',
      scripts: {
        start: 'bun dist/start.js'
      },
      dependencies: {
        // Add production dependencies here
      },
      engines: {
        bun: '>=1.0.25'
      }
    };
    
    write(
      join(DIST_DIR, 'package.json'),
      JSON.stringify(packageJson, null, 2)
    );
    
    logger.info('Production package.json created');
  }
}

// Main function
async function main() {
  try {
    logger.info(`Starting build optimization for ${env.NODE_ENV} environment`);
    
    // Step 1: Clean up
    cleanDistDirectory();
    
    // Step 2: Build the application
    buildApplication();
    
    // Step 3: Copy static assets
    copyStaticAssets();
    
    // Step 4: Create production package.json
    createProductionPackageJson();
    
    logger.info('Build optimization completed successfully');
  } catch (error) {
    logger.error('Build optimization failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    process.exit(1);
  }
}

// Run the script
main().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
}); 