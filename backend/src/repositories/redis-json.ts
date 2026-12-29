import type Redis from 'ioredis';
import type { z } from 'zod';

/**
 * Parses JSON stored in Redis and validates it with a Zod schema.
 */
export function parseStored<T>(schema: z.ZodType<T>, raw: string, label: string): T {
  const value: unknown = JSON.parse(raw);
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid stored ${label}: ${parsed.error.message}`);
  }
  return parsed.data;
}

/**
 * Deletes every Redis key that matches a glob pattern.
 */
export async function deleteByPattern(client: Redis, pattern: string): Promise<void> {
  let cursor = '0';
  do {
    const [next, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
    if (keys.length > 0) {
      await client.del(...keys);
    }
    cursor = next;
  } while (cursor !== '0');
}
