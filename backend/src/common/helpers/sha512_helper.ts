import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/**
 * Hash plain text string (password or refresh token) using SHA-512 hex digest.
 */
export function hash_sha512(plain_text: string): string {
  return createHash('sha512').update(plain_text, 'utf8').digest('hex');
}

/**
 * Constant-time comparison between a plain text value and an existing SHA-512 hex digest.
 */
export function verify_sha512(
  plain_text: string,
  expected_hash: string,
): boolean {
  if (typeof plain_text !== 'string' || typeof expected_hash !== 'string') {
    return false;
  }
  const computed_hex = hash_sha512(plain_text);
  const computed_buf = Buffer.from(computed_hex, 'utf8');
  const expected_buf = Buffer.from(expected_hash, 'utf8');

  if (computed_buf.length !== expected_buf.length) {
    return false;
  }
  return timingSafeEqual(computed_buf, expected_buf);
}

/**
 * Generate a cryptographically secure random hex token (used for Refresh Token & Stream Ticket).
 */
export function generate_secure_token(byte_length = 48): string {
  return randomBytes(byte_length).toString('hex');
}
