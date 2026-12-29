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
  test('groups digits the Indian way and keeps paise exact', () => {
    expect(formatPaise(5900000)).toBe('Rs 59,000');
    expect(formatPaise(11800000)).toBe('Rs 1,18,000');
    expect(formatPaise(123456789)).toBe('Rs 12,34,567.89');
    expect(formatPaise(5)).toBe('Rs 0.05');
    expect(formatPaise(-250000)).toBe('-Rs 2,500');
    expect(formatPaise(null)).toBe('Not stated');
  });
});

describe('buildEmailDraft', () => {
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
