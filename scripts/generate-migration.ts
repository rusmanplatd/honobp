#!/usr/bin/env bun
/// <reference types="bun-types" />

async function main() {
  console.log('Generating migration...');
  
  try {
    // Run drizzle-kit generate command using Bun.spawn
    const proc = Bun.spawn(["bunx", "drizzle-kit", "generate"], {
      stdout: "inherit",
      stderr: "inherit",
      env: process.env
    });
    
    const exitCode = await proc.exited;
    
    if (exitCode === 0) {
      console.log('Migration generated successfully!');
    } else {
      console.error(`Migration generation failed with code ${exitCode}`);
      throw new Error(`Process exited with code ${exitCode}`);
    }
  } catch (error) {
    console.error('Error generating migration:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Failed to generate migration:', error);
  process.exit(1);
});