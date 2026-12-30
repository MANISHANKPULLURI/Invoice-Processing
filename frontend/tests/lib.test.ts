import { describe, expect, test } from 'bun:test';
import { buildEmailDraft } from '../src/lib/email';
import { formatMoney, formatPaise, totalsLines } from '../src/lib/format';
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

describe('formatMoney', () => {
  test('writes each currency with its own symbol, grouping and precision', () => {
    expect(formatMoney(11800000, 'INR')).toBe('\u20B91,18,000.00');
    expect(formatMoney(11800000, null)).toBe('\u20B91,18,000.00');
    expect(formatMoney(11800000, 'USD')).toBe('$118,000.00');
    expect(formatMoney(123456, 'EUR')).toBe('\u20AC1,234.56');
    expect(formatMoney(123456, 'GBP')).toBe('\u00A31,234.56');
    expect(formatMoney(1234567, 'JPY')).toBe('\u00A51,234,567');
    expect(formatMoney(12345, 'KWD')).toBe('KWD 12.345');
    expect(formatMoney(-5, 'USD')).toBe('-$0.05');
    expect(formatMoney(100, 'XYZ')).toBe('XYZ 1.00');
  });

  test('handles missing and invalid amounts', () => {
    expect(formatMoney(null, 'USD')).toBe('Not stated');
    expect(formatMoney(10.5, 'USD')).toBe('Invalid amount');
  });

  test('lists totals one currency per line and never adds different currencies together', () => {
    expect(
      totalsLines([
        { currency: 'INR', amount: 15930000 },
        { currency: 'USD', amount: 240000 },
      ]),
    ).toEqual(['\u20B91,59,300.00', '$2,400.00']);
    expect(totalsLines([{ currency: 'INR', amount: 0 }])).toEqual(['-']);
    expect(totalsLines([])).toEqual(['-']);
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

  test('explains a missing field in plain words and asks for exactly that', () => {
    const draft = buildEmailDraft(heldInvoice());

    expect(draft?.audience).toBe('VENDOR');
    expect(draft?.subject).toBe('Invoice scan.pdf is on hold: details missing');
    expect(draft?.body).toContain('1. The invoice does not show: invoice number.');
    expect(draft?.body).toContain('- A corrected invoice that includes invoice number.');
    expect(draft?.body).toContain('Please quote our reference inv-1');
  });

  test('returns nothing for an approved invoice', () => {
    expect(buildEmailDraft(heldInvoice({ decision: 'APPROVE', checks: [] }))).toBeNull();
  });

  test('sends a bank change to the team, never to the vendor, with a call checklist', () => {
    const invoice = heldInvoice({
      vendorContact: {
        name: 'Sahyadri Tools',
        email: 'ap@sahyadri.example',
        phone: '+91 90000 00005',
      },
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

    const draft = buildEmailDraft(invoice);

    expect(draft?.audience).toBe('INTERNAL');
    expect(draft?.to).toBeNull();
    expect(draft?.subject).toContain('Verify bank details before paying Sahyadri Tools');
    expect(draft?.body).toContain('On the invoice: Account 999999999999');
    expect(draft?.body).toContain('On file: Account 100000000005');
    expect(draft?.body).toContain('Call Sahyadri Tools on +91 90000 00005');
    expect(draft?.body).toContain('Do not use a number or email printed on the invoice');
  });

  test('says an earlier invoice was approved without internal record numbers', () => {
    const draft = buildEmailDraft(
      heldInvoice({
        decision: 'REJECT',
        fields: {
          invoiceNumber: 'INV/45',
          invoiceDate: '2026-12-05',
          total: 3540000,
          poNumber: 'PO-1003',
        } as Invoice['fields'],
        checks: [
          {
            code: 'DUPLICATE',
            status: 'FAIL',
            severity: 'REJECT',
            message: 'Invoice number INV/45 (normalised INV45) matches approved invoice INV-0045.',
            invoiceValue: 'INV/45 (normalised INV45)',
            expectedValue:
              'INV-0045 (normalised INV45) on record 6ad0fd6c-e25d-47e9-ab85-5a6ef491cfe0',
            nextAction: 'Do not pay.',
          },
        ],
      }),
    );

    expect(draft?.subject).toBe('Invoice INV/45 cannot be paid');
    expect(draft?.body).toContain(
      'Thank you for invoice INV/45, dated 2026-12-05, against PO-1003, for \u20B935,400.00.',
    );
    expect(draft?.body).toContain('which has been approved (INV-0045)');
    expect(draft?.body).not.toContain('6ad0fd6c');
    expect(draft?.body).not.toContain('normalised');
  });

  test('writes amounts of a foreign invoice in its own currency', () => {
    const draft = buildEmailDraft(
      heldInvoice({
        fields: {
          invoiceNumber: 'NW-77',
          invoiceDate: '2026-12-10',
          total: 1000001,
          poNumber: 'PO-2001',
          currency: 'USD',
        } as Invoice['fields'],
        checks: [
          {
            code: 'OVER_PO_LIMIT',
            status: 'FAIL',
            severity: 'HOLD',
            message: 'over',
            invoiceValue: '$10,000.01',
            expectedValue: '$10,000.00',
            nextAction: 'Amend the PO.',
          },
        ],
      }),
    );

    expect(draft?.body).toContain('for $10,000.01.');
    expect(draft?.body).toContain('The balance available is $10,000.00.');
    expect(draft?.body).not.toContain('\u20B9');
  });

  test('numbers several problems and counts the extra ones in the subject', () => {
    const draft = buildEmailDraft(
      heldInvoice({
        checks: [
          {
            code: 'OVER_PO_LIMIT',
            status: 'FAIL',
            severity: 'HOLD',
            message: 'PO-1004 is over.',
            invoiceValue: '\u20B953,100.00',
            expectedValue: '\u20B936,400.00',
            nextAction: 'Amend the PO.',
          },
          {
            code: 'ARITHMETIC',
            status: 'FAIL',
            severity: 'HOLD',
            message: 'Items do not match the subtotal.',
            invoiceValue: 'a',
            expectedValue: 'b',
            nextAction: 'Fix it.',
          },
        ],
      }),
    );

    expect(draft?.subject).toBe('Invoice scan.pdf is on hold: above the PO balance and 1 more');
    expect(draft?.body).toContain('1. ');
    expect(draft?.body).toContain('2. The amounts on the invoice do not add up.');
    expect(draft?.body).toContain('The balance available is \u20B936,400.00');
  });
});
