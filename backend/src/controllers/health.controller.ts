import type { Request, Response } from 'express';
import { redis } from '../config/redis';

/**
 * Checks whether Redis answers a ping within a short timeout.
 */
export async function pingRedis(timeoutMs = 2000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Redis ping timed out')), timeoutMs);
  });

  try {
    const reply = await Promise.race([redis.ping(), timeout]);
    return reply === 'PONG';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reports API and Redis health.
 */
export async function healthController(_req: Request, res: Response): Promise<void> {
  const healthy = await pingRedis();
  res
    .status(healthy ? 200 : 503)
    .json({ status: healthy ? 'ok' : 'degraded', redis: healthy ? 'ok' : 'unavailable' });
}
