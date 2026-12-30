import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { InvoiceExtractor } from '../src/interfaces/invoice-extractor';
import { AiRequestError } from '../src/services/groq-extractor';
import {
  SavedExtractionFallbackExtractor,
  loadSavedExtractions,
} from '../src/services/saved-extractions';
import { extractionResultSchema } from '../src/schemas/invoice.schema';
import { sha256Hex } from '../src/utils/hash';

const samplesDir = join(import.meta.dir, '..', 'samples');

/**
 * Builds a primary extractor that always fails with a request error.
 */
function failingExtractor(): InvoiceExtractor {
  return {
    extract: () => Promise.reject(new AiRequestError('AI unavailable', 503)),
  };
}

describe('saved extractions', () => {
  test('loads one saved extraction per bundled sample indexed by PDF hash', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    expect(saved.size).toBe(11);
    const pdf = await readFile(join(samplesDir, '01-clean.pdf'));
    const entry = saved.get(sha256Hex(pdf));
    expect(entry?.fileName).toBe('01-clean.pdf');
    expect(entry?.fields.invoiceNumber).toBe('NOS-101');
    expect(entry?.hasTextLayer).toBe(true);
  });

  test('falls back to the saved extraction with source SAVED for a bundled PDF', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    const extractor = new SavedExtractionFallbackExtractor(failingExtractor(), saved);
    const pdf = await readFile(join(samplesDir, '02-scan-no-number.pdf'));
    const result = await extractor.extract(pdf);
    expect(extractionResultSchema.parse(result).source).toBe('SAVED');
    expect(result.hasTextLayer).toBe(false);
    expect(result.fields.invoiceNumber).toBeNull();
    expect(result.fields.total).toBe(2360000);
    expect(result.evidence.total).toBe('23,600.00');
  });

  test('rethrows the AI error for a file that is not a bundled sample', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    const extractor = new SavedExtractionFallbackExtractor(failingExtractor(), saved);
    const pdf = Buffer.from('%PDF-1.4 unknown file', 'utf8');
    let caught: unknown = null;
    try {
      await extractor.extract(pdf);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiRequestError);
    expect(caught instanceof AiRequestError ? caught.status : null).toBe(503);
  });

  test('returns the AI result without using the saved extraction when the primary succeeds', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    const pdf = await readFile(join(samplesDir, '01-clean.pdf'));
    const aiResult = extractionResultSchema.parse({
      fields: saved.get(sha256Hex(pdf))?.fields,
      evidence: { invoiceNumber: 'NOS-101' },
      source: 'AI',
      hasTextLayer: true,
    });
    const primary: InvoiceExtractor = { extract: () => Promise.resolve(aiResult) };
    const extractor = new SavedExtractionFallbackExtractor(primary, saved);
    const result = await extractor.extract(pdf);
    expect(result.source).toBe('AI');
    expect(result.evidence.invoiceNumber).toBe('NOS-101');
  });
});
