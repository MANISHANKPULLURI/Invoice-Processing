import type { ExtractionResult } from '../schemas/invoice.schema';

export interface ExtractionCacheRepository {
  get(sha256: string): Promise<ExtractionResult | null>;
  set(sha256: string, result: ExtractionResult): Promise<void>;
}
