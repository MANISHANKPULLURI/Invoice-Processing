import { createHash } from 'node:crypto';

/**
 * Returns the lowercase hex SHA-256 digest of the given bytes.
 */
export function sha256Hex(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}
