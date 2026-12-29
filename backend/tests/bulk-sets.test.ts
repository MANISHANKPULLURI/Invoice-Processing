import { describe, expect, test } from 'bun:test';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const batchDir = join(import.meta.dir, '..', 'samples', 'batch-50');

const setsSchema = z.object({
  sets: z.record(
    z.string(),
    z.object({
      files: z.array(
        z.object({
          fileName: z.string(),
          vendorName: z.string(),
          expectedDecision: z.enum(['APPROVE', 'HOLD', 'REJECT']),
          expectedFailedChecks: z.array(z.string()),
        }),
      ),
    }),
  ),
});

/**
 * Loads the curated bulk sets written by the generator script.
 */
async function loadSets() {
  const raw = await readFile(join(batchDir, 'bulk-sets.json'), 'utf8');
  return setsSchema.parse(JSON.parse(raw) as unknown).sets;
}

describe('curated bulk sample sets', () => {
  test('point at real sample PDFs and keep the original processing order', async () => {
    const sets = await loadSets();
    const names = (await readdir(batchDir)).filter((name) => name.endsWith('.pdf')).sort();

    for (const size of ['10', '20']) {
      const files = (sets[size]?.files ?? []).map((file) => file.fileName);
      expect(files).toHaveLength(Number(size));
      expect(files.every((file) => names.includes(file))).toBe(true);
      expect([...files].sort()).toEqual(files);
    }
  });

  test('cover many vendors and every kind of outcome', async () => {
    const sets = await loadSets();
    const summarise = (size: string) => {
      const files = sets[size]?.files ?? [];
      return {
        vendors: new Set(files.map((file) => file.vendorName)).size,
        types: new Set(
          files.map(
            (file) => `${file.expectedDecision}:${[...file.expectedFailedChecks].sort().join('+')}`,
          ),
        ).size,
        decisions: new Set(files.map((file) => file.expectedDecision)),
        codes: new Set(files.flatMap((file) => file.expectedFailedChecks)),
      };
    };
    const quick = summarise('10');
    const full = summarise('20');

    expect(quick.vendors).toBeGreaterThanOrEqual(5);
    expect(quick.types).toBeGreaterThanOrEqual(9);
    expect([...quick.decisions].sort()).toEqual(['APPROVE', 'HOLD', 'REJECT']);
    for (const code of ['MISSING_FIELD', 'DUPLICATE', 'BANK_MISMATCH', 'DOC_RECEIPT']) {
      expect(quick.codes.has(code)).toBe(true);
    }
    expect(full.vendors).toBeGreaterThanOrEqual(6);
    expect(full.types).toBeGreaterThanOrEqual(12);
    for (const code of [
      'OVER_PO_LIMIT',
      'CHARGE_NOT_ALLOWED',
      'POSSIBLE_DUPLICATE',
      'UNKNOWN_VENDOR',
      'PO_INVALID',
      'ITEM_MISMATCH',
      'DOC_NOT_INVOICE',
    ]) {
      expect(full.codes.has(code)).toBe(true);
    }
  });
});
