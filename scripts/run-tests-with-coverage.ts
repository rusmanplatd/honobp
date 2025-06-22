#!/usr/bin/env bun
/**
 * Run tests with coverage reporting
 */

import { spawnSync } from 'child_process';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

// Ensure coverage directory exists
const coverageDir = join(process.cwd(), 'coverage');
if (!existsSync(coverageDir)) {
  mkdirSync(coverageDir, { recursive: true });
}

console.log('Running tests with coverage...');

// Run tests with coverage
const result = spawnSync('bun', ['test', '--coverage'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'test'
  }
});

if (result.status !== 0) {
  console.error('Tests failed');
  process.exit(result.status || 1);
}

// Generate HTML report from lcov data
console.log('Generating HTML coverage report...');

try {
  const htmlResult = spawnSync('bunx', ['lcov-to-html', '-o', 'coverage/html', '--title', 'HonoBP Test Coverage'], {
    stdio: 'inherit'
  });

  if (htmlResult.status === 0) {
    console.log('HTML coverage report generated at coverage/html/index.html');
  } else {
    console.error('Failed to generate HTML coverage report');
    console.log('You may need to install lcov-to-html: bunx lcov-to-html');
  }
} catch (error) {
  console.error('Error generating HTML report:', error);
}

// Create a simple summary file
console.log('Creating coverage summary...');
const summaryPath = join(coverageDir, 'summary.txt');
const date = new Date().toISOString();

writeFileSync(summaryPath, `Test Coverage Summary (${date})\n\n`);
writeFileSync(summaryPath, `See coverage/html/index.html for detailed report.\n`, { flag: 'a' });

console.log('Coverage information saved to coverage/summary.txt'); 