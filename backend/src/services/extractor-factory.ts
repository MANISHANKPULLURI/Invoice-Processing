import { join } from 'node:path';
import type Redis from 'ioredis';
import { env } from '../config/env';
import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import { RedisExtractionCacheRepository } from '../repositories/redis-extraction-cache.repository';
import { CachingExtractor } from './caching-extractor';
import { GroqExtractor } from './groq-extractor';
import { SavedExtractionFallbackExtractor, loadSavedExtractions } from './saved-extractions';

/**
 * Builds the production extractor: cache, then Groq with a fallback model, then saved extractions.
 */
export async function createProductionExtractor(
  client: Redis,
  prefix: string,
  samplesDir = join(process.cwd(), 'samples'),
): Promise<InvoiceExtractor> {
  const saved = await loadSavedExtractions(samplesDir);
  const groq = new GroqExtractor({
    apiKey: env.GROQ_API_KEY,
    textModel: env.GROQ_MODEL,
    visionModel: env.GROQ_VISION_MODEL,
    fallbackModel: env.GROQ_FALLBACK_MODEL,
  });
  const withSaved = new SavedExtractionFallbackExtractor(groq, saved);
  return new CachingExtractor(withSaved, new RedisExtractionCacheRepository(client, prefix));
}
