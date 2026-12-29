export const APP_REDIS_PREFIX = 'invoice-processing';
export const EXTRACT_QUEUE_NAME = 'extract';
export const DECIDE_QUEUE_NAME = 'decide';
export const EXTRACT_ATTEMPTS = 4;
export const EXTRACT_BACKOFF_MS = 1000;
export const EXTRACT_RATE_LIMIT_BACKOFF_MS = 20000;
export const EXTRACT_CONCURRENCY = 2;
export const DECIDE_CONCURRENCY = 1;
export const DECIDE_BATCH_ATTEMPTS = 3;

/**
 * Builds the BullMQ key prefix for the app namespace.
 */
export function bullPrefix(appPrefix: string): string {
  return `${appPrefix}:bull`;
}
