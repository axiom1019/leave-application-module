/*
 * Small security helpers used by sign-in: random tokens, SHA-256 hashes and a compare that takes the
 * same time whether the strings match or not (so nobody can guess a secret by timing the answer).
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** A random token of `bytes` bytes, written as URL-safe text. */
export function randomToken(bytes: number): string {
  return randomBytes(bytes).toString('base64url');
}

/** SHA-256 of the text, as 64 hex characters. The database stores these instead of secrets. */
export function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** A random 6-digit code, "000000" to "999999". */
export function sixDigitCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** True when both strings are the same. Takes the same time for any two strings of equal length. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}
