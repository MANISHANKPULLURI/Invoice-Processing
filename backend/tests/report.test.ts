import { describe, expect, test } from 'bun:test';
import { buildBatchReport, reportFileName } from '../src/services/report.service';
import type { Invoice } from '../src/schemas/workflow.schema';
import type { BatchDetail } from '../src/services/batch.service';
import { readPdf } from '../src/services/pdf';

/**
 * Builds a decided invoice with just the fields the report reads.
 */
function invoice(index: number, reason: string): Invoice {
  return {
    id: `inv-${index}`,
    batchId: 'batch-1',
    fileName: `file-${index}.pdf`,
    status: 'DECIDED',
    decision: index % 3 === 0 ? 'REJECT' : index % 2 === 0 ? 'HOLD' : 'APPROVE',
    reason,
    nextAction: 'Ask the vendor to fix it.',
    fields: {
      invoiceNumber: `INV-${index}`,
      invoiceDate: '2026-12-10',
      vendorName: 'Nimbus Office Supplies',
      gstin: '36AABCN1234F1Z5',
      poNumber: 'PO-1001',
      subtotal: 5000000,
      tax: 900000,
      total: 5900000,
    },
    extractionSource: 'AI',
    hasTextLayer: true,
    checks: [
      {
        code: 'DUPLICATE',
        status: 'FAIL',
        severity: 'REJECT',
        message: 'Same invoice number.',
        invoiceValue: 'a',
        expectedValue: 'b',
        nextAction: 'Do not pay.',
      },
    ],
    reviews: [],
  } as unknown as Invoice;
}

describe('batch report layout', () => {
  test('splits a large run over several pages and survives a very long reason', async () => {
    const invoices = Array.from({ length: 60 }, (_, index) =>
      invoice(index + 1, index === 5 ? 'Very long reason. '.repeat(400) : 'Short reason.'),
    );
    const batch = {
      id: 'batch-1',
      submitterName: 'Asha Rao',
      submitterEmail: 'asha@company.example',
      createdAt: '2026-12-30T10:00:00.000Z',
      invoices,
    } as unknown as BatchDetail;

    const pdf = await buildBatchReport(batch, []);
    const reading = await readPdf(Buffer.from(pdf));

    expect(reading.text).toContain('6. Invoice details');
    expect(reading.text).toContain('file-60.pdf');
    expect(reading.text).toContain('Not an approved vendor');
    expect(reading.text).toMatch(/Page \d+ of \d+/);
  });

  test('ends the report with a pie chart and a bar chart of findings', async () => {
    const invoices = [
      invoice(1, 'Short reason.'),
      invoice(2, 'Short reason.'),
      invoice(3, 'Short reason.'),
    ];
    const batch = {
      id: 'batch-charts',
      submitterName: 'Asha Rao',
      submitterEmail: 'asha@company.example',
      createdAt: '2026-12-30T10:00:00.000Z',
      invoices,
    } as unknown as BatchDetail;

    const pdf = await buildBatchReport(batch, []);
    const reading = await readPdf(Buffer.from(pdf));

    expect(reading.text).toContain('7. Findings charts');
    expect(reading.text).toContain('Share of findings by rule');
    expect(reading.text).toContain('Invoices per rule');
    expect(reading.text).toContain('Duplicate of an approved invoice');
    expect(reading.text).toContain('100%');
    expect(reading.text.indexOf('7. Findings charts')).toBeGreaterThan(
      reading.text.indexOf('6. Invoice details'),
    );
  });

  test('names the report file after the run name given at upload', async () => {
    const batch = {
      id: 'batch-12345678',
      name: 'December vendor bills',
      submitterName: 'Asha Rao',
      submitterEmail: 'asha@company.example',
      createdAt: '2026-12-30T10:00:00.000Z',
      invoices: [invoice(1, 'Short reason.')],
    } as unknown as BatchDetail;
    const unnamed = { ...batch, name: null } as unknown as BatchDetail;

    expect(reportFileName(batch)).toBe('December-vendor-bills-report.pdf');
    expect(reportFileName(unnamed)).toBe('batch-report-batch-12.pdf');
    const pdf = await buildBatchReport(batch, []);
    const reading = await readPdf(Buffer.from(pdf));
    expect(reading.text).toContain('December vendor bills');
    expect(reading.text).toContain('7. Findings charts');
  });
});
