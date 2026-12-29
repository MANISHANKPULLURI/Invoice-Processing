import type Redis from 'ioredis';
import type { ExtractionCacheRepository } from '../interfaces/extraction-cache.repository';
import { extractionResultSchema, type ExtractionResult } from '../schemas/invoice.schema';
import { parseStored } from './redis-json';

const CACHE_TTL_SECONDS = 24 * 60 * 60;

export class RedisExtractionCacheRepository implements ExtractionCacheRepository {
  private readonly prefix: string;

  constructor(
    private readonly client: Redis,
    prefix: string,
  ) {
    this.prefix = `${prefix}:extraction-cache`;
  }

  /**
   * Finds a cached extraction by the SHA-256 of the PDF bytes.
   */
  async get(sha256: string): Promise<ExtractionResult | null> {
    const raw = await this.client.get(`${this.prefix}:${sha256}`);
    return raw === null
      ? null
      : parseStored(extractionResultSchema, raw, `cached extraction ${sha256}`);
  }

  /**
   * Stores an extraction for a day so the same file is not sent to the model twice.
   */
  async set(sha256: string, result: ExtractionResult): Promise<void> {
    await this.client.set(
      `${this.prefix}:${sha256}`,
      JSON.stringify(result),
      'EX',
      CACHE_TTL_SECONDS,
    );
  }
}
