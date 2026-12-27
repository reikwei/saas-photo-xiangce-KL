#!/usr/bin/env node
import { pbkdf2Sync, randomBytes } from 'node:crypto';

const ITERATIONS = 100000;
const KEY_LEN = 32;
const SALT_LEN = 16;

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/hash-password.mjs <password>');
  process.exit(1);
}

const salt = randomBytes(SALT_LEN);
const hash = pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, 'sha256');
console.log(`pbkdf2$${ITERATIONS}$${salt.toString('base64')}$${hash.toString('base64')}`);
