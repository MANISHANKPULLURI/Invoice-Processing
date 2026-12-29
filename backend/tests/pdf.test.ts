import { describe, expect, test } from 'bun:test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PdfReadError, readPdf } from '../src/services/pdf';
import { baseSamples } from '../scripts/sample-defs';

const samplesDir = join(import.meta.dir, '..', 'samples');
const MAX_SAMPLE_BYTES = 200 * 1024;

describe('PDF reading', () => {
  test('reads the text layer of a text PDF without rendering images', async () => {
    const pdf = await readFile(join(samplesDir, '01-clean.pdf'));
    const reading = await readPdf(pdf);
    expect(reading.hasTextLayer).toBe(true);
    expect(reading.pageImages).toEqual([]);
    expect(reading.text).toContain('Nimbus Office Supplies');
    expect(reading.text).toContain('NOS-101');
    expect(reading.text).toContain('59,000.00');
  });

  test('reports no text layer and renders page images for the scanned sample', async () => {
    const pdf = await readFile(join(samplesDir, '02-scan-no-number.pdf'));
    const reading = await readPdf(pdf);
    expect(reading.hasTextLayer).toBe(false);
    expect(reading.text).toBe('');
    expect(reading.pageImages).toHaveLength(1);
    const first = reading.pageImages[0];
    expect(first).toBeDefined();
    expect(first && first.length > 1000).toBe(true);
    expect(first && first[0] === 0xff && first[1] === 0xd8).toBe(true);
  });

  test('rejects a corrupt file with PdfReadError', async () => {
    const broken = Buffer.from('%PDF-1.4 not a real document', 'utf8');
    let caught: unknown = null;
    try {
      await readPdf(broken);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(PdfReadError);
  });
});

describe('sample PDF sizes', () => {
  test('keeps every bundled sample PDF under 200 KB', async () => {
    for (const spec of baseSamples) {
      const pdf = await readFile(join(samplesDir, spec.fileName));
      expect(pdf.length).toBeLessThan(MAX_SAMPLE_BYTES);
    }
  });

  test('keeps every batch PDF under 200 KB', async () => {
    const batchDir = join(samplesDir, 'batch-50');
    const files = (await readdir(batchDir)).filter((name) => name.endsWith('.pdf'));
    expect(files).toHaveLength(50);
    for (const file of files) {
      const pdf = await readFile(join(batchDir, file));
      expect(pdf.length).toBeLessThan(MAX_SAMPLE_BYTES);
    }
  });
});
