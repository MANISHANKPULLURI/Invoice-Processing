import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import { savedExtractionFileSchema } from '../schemas/extraction-file.schema';
import {
  extractionResultSchema,
  type Evidence,
  type ExtractionResult,
  type InvoiceFields,
} from '../schemas/invoice.schema';
import { sha256Hex } from '../utils/hash';

export interface SavedExtraction {
  fileName: string;
  sha256: string;
  hasTextLayer: boolean;
  fields: InvoiceFields;
  evidence: Evidence;
}

const SAVED_EXTRACTION_SUFFIX = '.extraction.json';

/**
 * Loads every saved extraction file in a directory and indexes it by PDF hash.
 */
export async function loadSavedExtractions(
  directory: string,
): Promise<Map<string, SavedExtraction>> {
  const entries = await readdir(directory, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(SAVED_EXTRACTION_SUFFIX))
    .map((entry) => entry.name)
    .sort();
  const saved = new Map<string, SavedExtraction>();
  for (const name of names) {
    const content = await readFile(join(directory, name), 'utf8');
    const raw: unknown = JSON.parse(content);
    const parsed = savedExtractionFileSchema.parse(raw);
    if (saved.has(parsed.sha256)) {
      throw new Error(`Duplicate saved extraction hash in ${name}`);
    }
    saved.set(parsed.sha256, parsed);
  }
  return saved;
}

/**
 * Falls back to a bundled sample's saved extraction when the AI extractor fails.
 */
export class SavedExtractionFallbackExtractor implements InvoiceExtractor {
  private readonly primary: InvoiceExtractor;
  private readonly saved: ReadonlyMap<string, SavedExtraction>;

  constructor(primary: InvoiceExtractor, saved: ReadonlyMap<string, SavedExtraction>) {
    this.primary = primary;
    this.saved = saved;
  }

  /**
   * Extracts several PDFs, falling back to saved extractions for bundled samples that fail.
   */
  async extractMany(pdfs: Buffer[]): Promise<Array<ExtractionResult | Error>> {
    const outcomes: Array<ExtractionResult | Error> = [];
    if (this.primary.extractMany) {
      outcomes.push(...(await this.primary.extractMany(pdfs)));
    } else {
      for (const pdf of pdfs) {
        try {
          outcomes.push(await this.primary.extract(pdf));
        } catch (error) {
          outcomes.push(error instanceof Error ? error : new Error('Unknown extraction error'));
        }
      }
    }
    return pdfs.map((pdf, index) => {
      const outcome = outcomes[index] ?? new Error('Extraction did not run.');
      if (!(outcome instanceof Error)) {
        return outcome;
      }
      const saved = this.saved.get(sha256Hex(pdf));
      return saved === undefined ? outcome : this.fromSaved(saved);
    });
  }

  /**
   * Builds the extraction result for a saved bundled sample.
   */
  private fromSaved(saved: SavedExtraction): ExtractionResult {
    return extractionResultSchema.parse({
      fields: saved.fields,
      evidence: saved.evidence,
      source: 'SAVED',
      hasTextLayer: saved.hasTextLayer,
    });
  }

  /**
   * Runs the AI extractor first and uses the saved extraction only for a matching bundled PDF.
   */
  async extract(pdf: Buffer): Promise<ExtractionResult> {
    try {
      return await this.primary.extract(pdf);
    } catch (error) {
      const saved = this.saved.get(sha256Hex(pdf));
      if (saved === undefined) {
        throw error;
      }
      return this.fromSaved(saved);
    }
  }
}
