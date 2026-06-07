/**
 * hash.ts — thin bcrypt wrapper for browser-safe password hashing.
 *
 * Uses bcryptjs (pure-JS), which works in Vite/browser without Node crypto.
 * Salt rounds = 10: ~100ms on a modern CPU — fast enough for UX, slow enough to resist brute-force.
 */
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

/** Returns true if the string already looks like a bcrypt hash. */
export function isBcryptHash(value: string): boolean {
  return typeof value === 'string' && value.startsWith('$2');
}

/** Hash a plain-text password. Always produces a new bcrypt hash. */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

/**
 * Compare a plain-text password against a stored value.
 * If the stored value is a bcrypt hash → use bcrypt compare.
 * If the stored value is still plain text (legacy / not yet migrated) → direct compare.
 * This lets login keep working during the migration window.
 */
export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (isBcryptHash(stored)) {
    return bcrypt.compare(plain, stored);
  }
  // Legacy: plain-text comparison (will be re-hashed by migration)
  return plain === stored;
}
