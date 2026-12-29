import type { ExtractionCacheRepository } from '../interfaces/extraction-cache.repository';
import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import type { ExtractionResult } from '../schemas/invoice.schema';
import { sha256Hex } from '../utils/hash';

/**
 * Reuses earlier AI extractions of identical files so the model is called only for new files.
 */
export class CachingExtractor implements InvoiceExtractor {
  constructor(
    private readonly inner: InvoiceExtractor,
    private readonly cache: ExtractionCacheRepository,
  ) {}

  /**
   * Returns a cached extraction when the same bytes were read before, otherwise extracts and stores.
   */
  async extract(pdf: Buffer): Promise<ExtractionResult> {
    const key = sha256Hex(pdf);
    const cached = await this.cache.get(key);
    if (cached !== null) {
      return cached;
    }
    const result = await this.inner.extract(pdf);
    await this.remember(key, result);
    return result;
  }

  /**
   * Extracts several PDFs, sending only unseen and unique files to the inner extractor.
   */
  async extractMany(pdfs: Buffer[]): Promise<Array<ExtractionResult | Error>> {
    const keys = pdfs.map((pdf) => sha256Hex(pdf));
    const results: Array<ExtractionResult | Error | null> = pdfs.map(() => null);
    const firstIndexByKey = new Map<string, number>();
    const missing: number[] = [];

    for (const [index, key] of keys.entries()) {
      const cached = await this.cache.get(key);
      if (cached !== null) {
        results[index] = cached;
      } else if (!firstIndexByKey.has(key)) {
        firstIndexByKey.set(key, index);
        missing.push(index);
      }
    }

    const inputs = missing
      .map((index) => pdfs[index])
      .filter((pdf): pdf is Buffer => pdf !== undefined);
    const fresh = await this.runInner(inputs);
    for (const [position, index] of missing.entries()) {
      const outcome = fresh[position] ?? new Error('Extraction did not run.');
      results[index] = outcome;
      const key = keys[index];
      if (key !== undefined && !(outcome instanceof Error)) {
        await this.remember(key, outcome);
      }
    }

    return keys.map((key, index) => {
      const own = results[index];
      if (own !== null && own !== undefined) {
        return own;
      }
      const first = firstIndexByKey.get(key);
      const shared = first === undefined ? null : results[first];
      return shared ?? new Error('Extraction did not run.');
    });
  }

  /**
   * Runs the inner extractor on a list, one by one when it cannot batch.
   */
  private async runInner(pdfs: Buffer[]): Promise<Array<ExtractionResult | Error>> {
    if (pdfs.length === 0) {
      return [];
    }
    if (this.inner.extractMany) {
      return this.inner.extractMany(pdfs);
    }
    const outcomes: Array<ExtractionResult | Error> = [];
    for (const pdf of pdfs) {
      try {
        outcomes.push(await this.inner.extract(pdf));
      } catch (error) {
        outcomes.push(error instanceof Error ? error : new Error('Unknown extraction error'));
      }
    }
    return outcomes;
  }

  /**
   * Stores only real AI results, never saved extractions.
   */
  private async remember(key: string, result: ExtractionResult): Promise<void> {
    if (result.source === 'AI') {
      await this.cache.set(key, result);
    }
  }
}
