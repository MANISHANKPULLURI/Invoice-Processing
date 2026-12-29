import { describe, expect, test } from 'bun:test';
import { buildEmailDraft } from '../src/lib/email';
import { formatPaise } from '../src/lib/format';
import type { Invoice } from '../src/lib/types';

/**
 * Builds a minimal held invoice for email tests.
 */
function heldInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv-1',
    batchId: 'batch-1',
    fileName: 'scan.pdf',
    fileSizeBytes: 100,
    sequence: 0,
    submitterName: 'Asha',
    submitterEmail: 'asha@company.example',
    createdAt: '2026-12-20T10:00:00.000Z',
    status: 'DECIDED',
    decision: 'HOLD',
    reason: 'Missing required information: invoice number.',
    nextAction: 'Ask the vendor for a corrected invoice.',
    fields: null,
    evidence: null,
    extractionSource: 'AI',
    hasTextLayer: false,
    stages: [],
    checks: [
      {
        code: 'MISSING_FIELD',
        status: 'FAIL',
        severity: 'HOLD',
        message: 'Missing required information: invoice number.',
        invoiceValue: 'Not stated: invoice number',
        expectedValue: 'invoice number',
        nextAction: 'Ask the vendor.',
      },
    ],
    reviews: [],
    audit: [],
    ...overrides,
  };
}

describe('formatPaise', () => {
  test('shows rupees with Indian grouping and exactly two decimals', () => {
    expect(formatPaise(5900000)).toBe('\u20B959,000.00');
    expect(formatPaise(11800000)).toBe('\u20B91,18,000.00');
    expect(formatPaise(123456789)).toBe('\u20B912,34,567.89');
    expect(formatPaise(1234567890)).toBe('\u20B91,23,45,678.90');
    expect(formatPaise(-250000)).toBe('-\u20B92,500.00');
  });

  test('is exact at paise and rupee boundaries', () => {
    expect(formatPaise(0)).toBe('\u20B90.00');
    expect(formatPaise(1)).toBe('\u20B90.01');
    expect(formatPaise(5)).toBe('\u20B90.05');
    expect(formatPaise(99)).toBe('\u20B90.99');
    expect(formatPaise(100)).toBe('\u20B91.00');
    expect(formatPaise(101)).toBe('\u20B91.01');
    expect(formatPaise(-1)).toBe('-\u20B90.01');
    expect(formatPaise(9007199254740991)).toBe('\u20B99,00,71,99,25,47,409.91');
  });

  test('handles missing and invalid amounts without throwing', () => {
    expect(formatPaise(null)).toBe('Not stated');
    expect(formatPaise(10.5)).toBe('Invalid amount');
    expect(formatPaise(Number.NaN)).toBe('Invalid amount');
  });
});

describe('buildEmailDraft', () => {
  test('addresses the vendor email on file when it is known', () => {
    const draft = buildEmailDraft(
      heldInvoice({
        vendorContact: {
          name: 'Kaveri Packaging',
          email: 'ap@kaveri.example',
          phone: '+91 90000 00002',
        },
      }),
    );

    expect(draft?.to).toBe('ap@kaveri.example');
    expect(draft?.body).toContain('Hello Kaveri Packaging,');
  });

  test('leaves the recipient empty when the vendor is unknown', () => {
    expect(buildEmailDraft(heldInvoice())?.to).toBeNull();
  });

  test('lists the failed checks for a held invoice', () => {
    const draft = buildEmailDraft(heldInvoice());

    expect(draft?.subject).toBe('Invoice scan.pdf is on hold');
    expect(draft?.body).toContain('- Missing required information: invoice number.');
  });

  test('returns nothing for an approved invoice', () => {
    expect(buildEmailDraft(heldInvoice({ decision: 'APPROVE', checks: [] }))).toBeNull();
  });

  test('warns about bank details for a fraud finding', () => {
    const invoice = heldInvoice({
      checks: [
        {
          code: 'BANK_MISMATCH',
          status: 'FAIL',
          severity: 'FRAUD',
          message: 'Bank details differ from the vendor record.',
          invoiceValue: 'Account 999999999999',
          expectedValue: 'Account 100000000005',
          nextAction: 'Call the number on file.',
        },
      ],
    });

    expect(buildEmailDraft(invoice)?.body).toContain('will not change payment details');
  });
});
