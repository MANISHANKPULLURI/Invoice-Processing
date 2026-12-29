import type { ExtractionResult } from '../schemas/invoice.schema';

export interface InvoiceExtractor {
  extract(pdf: Buffer): Promise<ExtractionResult>;
  extractMany?(pdfs: Buffer[]): Promise<Array<ExtractionResult | Error>>;
}
