#!/usr/bin/env node
/**
 * Lightweight Phase One workspace health check script.
 * Verifies required root directories and environment template presence.
 */
import fs from 'node:fs';
import path from 'node:path';

const requiredPaths = [
  'apps/desktop',
  'apps/admin',
  'apps/server',
  'packages/ui',
  'packages/types',
  'packages/validation',
  'packages/config',
  'docs',
  'assets/references',
  '.env.example',
];

const missing = requiredPaths.filter((p) => !fs.existsSync(path.resolve(process.cwd(), p)));

if (missing.length > 0) {
  console.error('Missing required workspace paths:', missing.join(', '));
  process.exit(1);
}

console.log('Oddform workspace structure verified:', requiredPaths.length, 'paths present.');
