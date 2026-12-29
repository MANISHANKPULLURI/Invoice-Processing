import type { BackoffStrategy } from 'bullmq';
import { AiRequestError } from '../services/groq-extractor';

/**
 * Builds the retry delay: exponential for most errors, a long wait for AI rate limit errors.
 */
export function createExtractBackoff(baseMs: number, rateLimitMs: number): BackoffStrategy {
  return (attemptsMade, _type, error) => {
    if (error instanceof AiRequestError && error.status === 429) {
      return rateLimitMs * attemptsMade;
    }
    return baseMs * 2 ** (attemptsMade - 1);
  };
}
