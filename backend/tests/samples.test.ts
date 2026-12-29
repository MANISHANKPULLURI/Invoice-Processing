import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { baseSamples, buildInvoiceFields } from '../scripts/sample-defs';
import { runDecision } from '../src/rules/index';
import { DEFAULT_SETTINGS } from '../src/schemas/procurement.schema';
import { readPdf } from '../src/services/pdf';
import { loadSavedExtractions } from '../src/services/saved-extractions';
import { sha256Hex } from '../src/utils/hash';
import { historyInvoices, seedPurchaseOrders, seedVendors } from './rules-fixtures';

const samplesDir = join(import.meta.dir, '..', 'samples');
const batchDir = join(samplesDir, 'batch-50');

const batchExpectedSchema = z.object({
  count: z.number().int(),
  summary: z.object({
    APPROVE: z.number().int(),
    HOLD: z.number().int(),
    REJECT: z.number().int(),
  }),
  invoices: z.array(
    z.object({
      fileName: z.string(),
      vendorName: z.string(),
      invoiceNumber: z.string().nullable(),
      poNumber: z.string().nullable(),
      expectedDecision: z.enum(['APPROVE', 'HOLD', 'REJECT']),
      expectedFailedChecks: z.array(z.string()),
    }),
  ),
});

/**
 * Sorts check codes so tests do not depend on rule order.
 */
function sortedCodes(codes: string[]): string[] {
  return [...codes].sort();
}

describe('bundled sample invoices', () => {
  test('each sample PDF matches its saved extraction and gives the expected decision', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    for (const [index, spec] of baseSamples.entries()) {
      const pdf = await readFile(join(samplesDir, spec.fileName));
      const entry = saved.get(sha256Hex(pdf));
      expect(entry).toBeDefined();
      expect(entry?.fileName).toBe(spec.fileName);
      if (!entry) {
        continue;
      }
      expect(entry.fields).toEqual(buildInvoiceFields(spec));
      expect(entry.hasTextLayer).toBe(spec.layout !== 'scan');

      const reading = await readPdf(pdf);
      expect(reading.hasTextLayer).toBe(entry.hasTextLayer);

      const result = runDecision({
        invoiceId: `sample-${index + 1}`,
        fields: entry.fields,
        hasTextLayer: reading.hasTextLayer,
        textLayer: reading.hasTextLayer ? reading.text : null,
        vendors: seedVendors,
        purchaseOrders: seedPurchaseOrders,
        invoices: historyInvoices,
        settings: DEFAULT_SETTINGS,
      });
      const failed = result.checks.filter((check) => check.status === 'FAIL').map((c) => c.code);
      expect({ file: spec.fileName, decision: result.decision }).toEqual({
        file: spec.fileName,
        decision: spec.expectedDecision,
      });
      expect(sortedCodes(failed)).toEqual(sortedCodes(spec.expectedFailedChecks));
      expect(result.reason.length).toBeGreaterThan(0);
      expect(result.nextAction.length).toBeGreaterThan(0);
    }
  });

  test('the scan sample has no invoice number and still runs the other checks', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    const pdf = await readFile(join(samplesDir, '02-scan-no-number.pdf'));
    const entry = saved.get(sha256Hex(pdf));
    expect(entry?.fields.invoiceNumber).toBeNull();
    expect(entry?.hasTextLayer).toBe(false);
    const reading = await readPdf(pdf);
    const result = runDecision({
      invoiceId: 'sample-scan',
      fields: entry?.fields ?? buildInvoiceFields(baseSamples[2] as (typeof baseSamples)[number]),
      hasTextLayer: false,
      textLayer: null,
      vendors: seedVendors,
      purchaseOrders: seedPurchaseOrders,
      invoices: historyInvoices,
      settings: DEFAULT_SETTINGS,
    });
    const failedCodes = result.checks.filter((c) => c.status === 'FAIL').map((c) => c.code);
    expect(failedCodes).toEqual(['MISSING_FIELD']);
    const ran = result.checks.filter((c) => c.status !== 'SKIPPED').map((c) => c.code);
    expect(ran).toContain('ARITHMETIC');
    expect(ran).toContain('OVER_PO_LIMIT');
    expect(reading.hasTextLayer).toBe(false);
  });
});

describe('50 invoice batch output', () => {
  test('expected results cover 50 unique PDFs and stay consistent with the decisions', async () => {
    const parsed = batchExpectedSchema.parse(
      JSON.parse(await readFile(join(batchDir, 'expected.json'), 'utf8')) as unknown,
    );
    expect(parsed.count).toBe(50);
    expect(parsed.invoices).toHaveLength(50);
    expect(new Set(parsed.invoices.map((entry) => entry.fileName)).size).toBe(50);

    const counts = { APPROVE: 0, HOLD: 0, REJECT: 0 };
    const allFailedChecks = new Set<string>();
    for (const entry of parsed.invoices) {
      counts[entry.expectedDecision] += 1;
      for (const code of entry.expectedFailedChecks) {
        allFailedChecks.add(code);
      }
      const pdf = await readFile(join(batchDir, entry.fileName));
      expect(pdf.length).toBeLessThan(200 * 1024);
      if (entry.expectedDecision === 'APPROVE') {
        expect(entry.expectedFailedChecks).toEqual([]);
      } else {
        expect(entry.expectedFailedChecks.length).toBeGreaterThan(0);
      }
      const hasRejectRule =
        entry.expectedFailedChecks.includes('DUPLICATE') ||
        entry.expectedFailedChecks.includes('DOC_RECEIPT');
      expect(entry.expectedDecision === 'REJECT').toBe(hasRejectRule);
    }
    expect(counts).toEqual(parsed.summary);
    expect(counts.APPROVE).toBeGreaterThan(0);
    expect(counts.HOLD).toBeGreaterThan(0);
    expect(counts.REJECT).toBeGreaterThan(0);
    for (const required of [
      'MISSING_FIELD',
      'BANK_MISMATCH',
      'DUPLICATE',
      'POSSIBLE_DUPLICATE',
      'OVER_PO_LIMIT',
      'PO_INVALID',
      'ITEM_MISMATCH',
      'CHARGE_NOT_ALLOWED',
      'DOC_NOT_INVOICE',
      'DOC_RECEIPT',
      'UNKNOWN_VENDOR',
    ]) {
      expect(allFailedChecks.has(required)).toBe(true);
    }
  });
});
