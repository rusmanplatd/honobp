#!/usr/bin/env bun
import { spawn } from 'child_process';

async function main() {
  console.log('Generating migration...');
  
  try {
    // Run drizzle-kit generate command with the updated syntax
    const process = spawn('bunx', ['drizzle-kit', 'generate'], {
      stdio: 'inherit',
      shell: true
    });
    
    return new Promise<void>((resolve, reject) => {
      process.on('close', (code) => {
        if (code === 0) {
          console.log('Migration generated successfully!');
          resolve();
        } else {
          console.error(`Migration generation failed with code ${code}`);
          reject(new Error(`Process exited with code ${code}`));
        }
      });
      
      process.on('error', (err) => {
        console.error('Error generating migration:', err);
        reject(err);
      });
    });
  } catch (error) {
    console.error('Error generating migration:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Failed to generate migration:', error);
  process.exit(1);
});