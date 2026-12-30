import { describe, expect, test } from 'bun:test';
import { summariseFindings, summariseVendorsAtRisk } from '../src/services/insights.service';
import type { Invoice } from '../src/schemas/workflow.schema';

/**
 * Builds a decided invoice with the given decision, vendor, total and failed rule codes.
 */
function invoice(
  id: string,
  decision: 'APPROVE' | 'HOLD' | 'REJECT',
  vendor: string,
  total: number,
  failed: string[],
  extra: Record<string, unknown> = {},
): Invoice {
  return {
    id,
    status: 'DECIDED',
    decision,
    fields: {
      invoiceNumber: `N-${id}`,
      invoiceDate: '2026-12-10',
      vendorName: vendor,
      gstin: '36AABCN1234F1Z5',
      poNumber: 'PO-1001',
      total,
      bankAccount: '100000000001',
      ifsc: 'TEST0000001',
      ...extra,
    },
    checks: failed.map((code) => ({ code, status: 'FAIL', severity: 'HOLD', message: 'x' })),
    reviews: [],
  } as unknown as Invoice;
}

describe('findings', () => {
  test('counts held and rejected invoices per rule with their money, and ignores approved ones', () => {
    const invoices = [
      invoice('1', 'HOLD', 'A', 5900000, ['OVER_PO_LIMIT', 'ARITHMETIC']),
      invoice('2', 'REJECT', 'A', 3540000, ['OVER_PO_LIMIT']),
      invoice('3', 'APPROVE', 'B', 100000, []),
      invoice('4', 'HOLD', 'B', 250000, ['MISSING_FIELD']),
    ];

    expect(summariseFindings(invoices)).toEqual([
      { code: 'OVER_PO_LIMIT', invoices: 2, amounts: [{ currency: 'INR', amount: 9440000 }] },
      { code: 'ARITHMETIC', invoices: 1, amounts: [{ currency: 'INR', amount: 5900000 }] },
      { code: 'MISSING_FIELD', invoices: 1, amounts: [{ currency: 'INR', amount: 250000 }] },
    ]);
  });

  test('ranks vendors by how many invoices are held or rejected', () => {
    const invoices = [
      invoice('1', 'HOLD', 'A', 100, ['X']),
      invoice('2', 'HOLD', 'A', 200, ['X']),
      invoice('3', 'REJECT', 'B', 900, ['X']),
      invoice('4', 'APPROVE', 'C', 5, []),
    ];

    expect(summariseVendorsAtRisk(invoices)).toEqual([
      { vendor: 'A', invoices: 2, amounts: [{ currency: 'INR', amount: 300 }] },
      { vendor: 'B', invoices: 1, amounts: [{ currency: 'INR', amount: 900 }] },
    ]);
  });

  test('is empty when nothing is held or rejected', () => {
    expect(summariseFindings([invoice('1', 'APPROVE', 'A', 100, [])])).toEqual([]);
  });
});
