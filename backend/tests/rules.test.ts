import { describe, expect, test } from 'bun:test';
import type { CheckResult } from '../src/schemas/decision.schema';
import { computeTolerance } from '../src/rules/helpers';
import { runDecision, type DecisionResult } from '../src/rules/index';
import { DEFAULT_SETTINGS } from '../src/schemas/procurement.schema';
import {
  historyInvoices,
  makeContext,
  makeFields,
  makePo,
  makeSplitPoFields,
  makeStoredInvoice,
  seedPurchaseOrders,
} from './rules-fixtures';

const CHECK_ORDER = [
  'DOC_RECEIPT',
  'DOC_NOT_INVOICE',
  'MISSING_FIELD',
  'TEXT_MISMATCH',
  'INVALID_VALUE',
  'ARITHMETIC',
  'UNKNOWN_VENDOR',
  'BANK_MISMATCH',
  'DUPLICATE',
  'POSSIBLE_DUPLICATE',
  'PO_INVALID',
  'ITEM_MISMATCH',
  'CHARGE_NOT_ALLOWED',
  'OVER_PO_LIMIT',
  'ABOVE_APPROVAL_LIMIT',
];

/**
 * Returns one check result from a decision by code.
 */
function getCheck(result: DecisionResult, code: string): CheckResult {
  const found = result.checks.find((check) => check.code === code);
  if (!found) {
    throw new Error(`Check ${code} missing`);
  }
  return found;
}

/**
 * Lists the codes of failed checks in order.
 */
function failedCodes(result: DecisionResult): string[] {
  return result.checks.filter((check) => check.status === 'FAIL').map((check) => check.code);
}

/**
 * Returns an ISO date shifted by the given number of days from today.
 */
function isoDateFromToday(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

describe('decision engine', () => {
  test('approves the clean invoice after running all 15 checks', () => {
    const result = runDecision(makeContext());

    expect(result.checks.map((check) => check.code)).toEqual(CHECK_ORDER);
    expect(failedCodes(result)).toEqual([]);
    expect(result.checks.every((check) => check.status === 'PASS')).toBe(true);
    expect(result.decision).toBe('APPROVE');
    expect(result.fraud).toBe(false);
    expect(result.reason).toBe('All 15 checks passed.');
    expect(result.nextAction).toBe('Ready for payment.');
  });

  test('keeps running every check and reports two faults on one invoice', () => {
    const result = runDecision(makeContext({}, { delivery: 50000, total: 5900000 }));

    expect(result.checks).toHaveLength(15);
    expect(failedCodes(result)).toEqual(['ARITHMETIC', 'CHARGE_NOT_ALLOWED']);
    expect(result.decision).toBe('HOLD');
    expect(result.reason.startsWith('2 checks failed:')).toBe(true);
    expect(result.reason).toContain('Subtotal plus charges and tax comes to ₹59,500.00');
    expect(result.reason).toContain('does not allow extra charges');
    expect(result.nextAction).toBeTruthy();
  });

  test('returns the strictest decision when a reject and a hold both fail', () => {
    const result = runDecision(makeContext({}, { documentType: 'RECEIPT', invoiceNumber: null }));

    expect(failedCodes(result)).toEqual(['DOC_RECEIPT', 'MISSING_FIELD']);
    expect(result.decision).toBe('REJECT');
    expect(result.reason.startsWith('2 checks failed:')).toBe(true);
    expect(result.nextAction).toContain('reconciliation');
  });

  test('puts a fraud failure first for the next action and flags fraud', () => {
    const result = runDecision(
      makeContext({}, { bankAccount: '999999999999', delivery: 50000, total: 5950000 }),
    );

    expect(failedCodes(result)).toEqual(['BANK_MISMATCH', 'CHARGE_NOT_ALLOWED']);
    expect(result.decision).toBe('HOLD');
    expect(result.fraud).toBe(true);
    expect(result.nextAction).toContain('number on file');
  });
});

describe('document checks', () => {
  test('rejects a receipt and sends it to reconciliation', () => {
    const result = runDecision(makeContext({}, { documentType: 'RECEIPT' }));
    const check = getCheck(result, 'DOC_RECEIPT');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('REJECT');
    expect(result.decision).toBe('REJECT');
    expect(result.nextAction).toContain('reconciliation');
  });

  test('holds a proforma, credit note or other document', () => {
    for (const documentType of ['PROFORMA', 'CREDIT_NOTE', 'OTHER'] as const) {
      const result = runDecision(makeContext({}, { documentType }));
      const check = getCheck(result, 'DOC_NOT_INVOICE');

      expect(check.status).toBe('FAIL');
      expect(check.severity).toBe('HOLD');
      expect(result.decision).toBe('HOLD');
    }
    expect(getCheck(runDecision(makeContext()), 'DOC_NOT_INVOICE').status).toBe('PASS');
  });
});

describe('MISSING_FIELD', () => {
  const cases: Array<[Parameters<typeof makeFields>[0], string]> = [
    [{ invoiceNumber: null }, 'invoice number'],
    [{ invoiceDate: null }, 'invoice date'],
    [{ vendorName: null }, 'vendor name'],
    [{ total: null }, 'total'],
    [{ bankAccount: null }, 'bank account'],
    [{ ifsc: null }, 'IFSC'],
  ];

  for (const [overrides, label] of cases) {
    test(`holds when ${label} is null`, () => {
      const result = runDecision(makeContext({}, overrides));
      const check = getCheck(result, 'MISSING_FIELD');

      expect(check.status).toBe('FAIL');
      expect(check.severity).toBe('HOLD');
      expect(check.message).toContain(label);
      expect(result.decision).toBe('HOLD');
    });
  }

  test('passes when all required fields are present', () => {
    expect(getCheck(runDecision(makeContext()), 'MISSING_FIELD').status).toBe('PASS');
  });
});

describe('TEXT_MISMATCH', () => {
  test('passes when the text layer holds the extracted values', () => {
    expect(getCheck(runDecision(makeContext()), 'TEXT_MISMATCH').status).toBe('PASS');
  });

  test('accepts amounts without commas or decimals and accounts with spaces', () => {
    const context = makeContext({
      textLayer: 'Invoice NOS/101 total 59000 account 1000 0000 0001',
    });

    expect(getCheck(runDecision(context), 'TEXT_MISMATCH').status).toBe('PASS');
  });

  test('holds when the total or invoice number is not in the text layer', () => {
    const result = runDecision(
      makeContext({ textLayer: 'Invoice No: OTHER-1\nTotal: 58,000.00\nAccount: 100000000001' }),
    );
    const check = getCheck(result, 'TEXT_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('HOLD');
    expect(check.message).toContain('invoice number NOS-101');
    expect(check.message).toContain('total ₹59,000.00');
    expect(result.decision).toBe('HOLD');
  });

  test('skips without a text layer and still allows approval', () => {
    const result = runDecision(makeContext({ hasTextLayer: false, textLayer: null }));
    const check = getCheck(result, 'TEXT_MISMATCH');

    expect(check.status).toBe('SKIPPED');
    expect(check.severity).toBeNull();
    expect(check.message).toContain('no text layer');
    expect(result.decision).toBe('APPROVE');
  });
});

describe('INVALID_VALUE', () => {
  for (const overrides of [
    { total: 0 },
    { total: -5900000 },
    { currency: 'XYZ' },
    { invoiceDate: isoDateFromToday(1) },
  ]) {
    test(`holds for ${JSON.stringify(overrides)}`, () => {
      const result = runDecision(makeContext({}, overrides));
      const check = getCheck(result, 'INVALID_VALUE');

      expect(check.status).toBe('FAIL');
      expect(check.severity).toBe('HOLD');
      expect(result.decision).toBe('HOLD');
    });
  }

  test('passes for a valid date on the boundary of today', () => {
    const result = runDecision(makeContext({}, { invoiceDate: isoDateFromToday(0) }));

    expect(getCheck(result, 'INVALID_VALUE').status).toBe('PASS');
  });
});

describe('ARITHMETIC', () => {
  test('holds when line items do not sum to the subtotal', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Office chair', quantity: 10, unitRate: 500000, amount: 4900000 },
          ],
        },
      ),
    );
    const check = getCheck(result, 'ARITHMETIC');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('Line items add up to ₹49,000.00');
    expect(check.message).toContain('subtotal says ₹50,000.00');
    expect(result.decision).toBe('HOLD');
  });

  test('allows exactly one rupee of difference and rejects one rupee more', () => {
    const oneRupeeOff = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Office chair', quantity: 10, unitRate: 500000, amount: 4999900 },
          ],
        },
      ),
    );
    const oneRupeeOnePaiseOff = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Office chair', quantity: 10, unitRate: 500000, amount: 4999899 },
          ],
        },
      ),
    );

    expect(getCheck(oneRupeeOff, 'ARITHMETIC').status).toBe('PASS');
    expect(getCheck(oneRupeeOnePaiseOff, 'ARITHMETIC').status).toBe('FAIL');
  });

  test('checks the total formula within one rupee', () => {
    const withinTolerance = runDecision(makeContext({}, { total: 5900100 }));
    const beyondTolerance = runDecision(makeContext({}, { total: 5900101 }));

    expect(getCheck(withinTolerance, 'ARITHMETIC').status).toBe('PASS');
    const check = getCheck(beyondTolerance, 'ARITHMETIC');
    expect(check.status).toBe('FAIL');
    expect(check.invoiceValue).toBe('₹59,001.01');
    expect(check.expectedValue).toBe('₹59,000.00');
  });

  test('includes charges and discount in the total formula', () => {
    const result = runDecision(
      makeContext({}, { delivery: 50000, otherCharges: 10000, discount: 5000, total: 5955000 }),
    );

    expect(getCheck(result, 'ARITHMETIC').status).toBe('PASS');
  });

  test('skips without enough figures and that skip blocks approval', () => {
    const result = runDecision(makeContext({}, { subtotal: null }));
    const check = getCheck(result, 'ARITHMETIC');

    expect(check.status).toBe('SKIPPED');
    expect(check.message).toContain('Not enough figures');
    expect(failedCodes(result)).toEqual([]);
    expect(result.decision).toBe('HOLD');
    expect(result.reason).toContain('Not enough figures');
  });
});

describe('UNKNOWN_VENDOR', () => {
  test('holds an unknown GSTIN', () => {
    const result = runDecision(makeContext({}, { gstin: '36AABCN9999F1Z5' }));
    const check = getCheck(result, 'UNKNOWN_VENDOR');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('36AABCN9999F1Z5');
    expect(result.decision).toBe('HOLD');
  });

  test('holds when vendor name and GSTIN disagree', () => {
    const result = runDecision(makeContext({}, { vendorName: 'Orion IT Services' }));
    const check = getCheck(result, 'UNKNOWN_VENDOR');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('Orion IT Services');
    expect(check.message).toContain('Nimbus Office Supplies');
  });

  test('holds an unknown vendor name when GSTIN is null', () => {
    const result = runDecision(makeContext({}, { gstin: null, vendorName: 'Unknown Traders' }));
    const check = getCheck(result, 'UNKNOWN_VENDOR');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('Unknown Traders');
    expect(result.decision).toBe('HOLD');
  });

  test('matches by name when GSTIN is null', () => {
    const result = runDecision(makeContext({}, { gstin: null }));

    expect(getCheck(result, 'UNKNOWN_VENDOR').status).toBe('PASS');
    expect(getCheck(result, 'BANK_MISMATCH').status).toBe('PASS');
  });
});

describe('BANK_MISMATCH', () => {
  test('flags a changed bank account as FRAUD with the number on file', () => {
    const result = runDecision(makeContext({}, { bankAccount: '999999999999' }));
    const check = getCheck(result, 'BANK_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('FRAUD');
    expect(check.message).toContain('999999999999');
    expect(check.message).toContain('100000000001');
    expect(check.invoiceValue).toContain('999999999999');
    expect(check.expectedValue).toContain('100000000001');
    expect(check.nextAction).toContain('+91-9000000001');
    expect(check.nextAction).toContain('number on file');
    expect(result.decision).toBe('HOLD');
    expect(result.fraud).toBe(true);
  });

  test('flags a changed IFSC as FRAUD', () => {
    const result = runDecision(makeContext({}, { ifsc: 'TEST9999999' }));
    const check = getCheck(result, 'BANK_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('FRAUD');
    expect(check.invoiceValue).toContain('TEST9999999');
    expect(check.expectedValue).toContain('TEST0000001');
  });

  test('skips with a reason when there is no approved vendor', () => {
    const result = runDecision(
      makeContext({}, { gstin: '36AABCN9999F1Z5', vendorName: 'Unknown Traders' }),
    );
    const check = getCheck(result, 'BANK_MISMATCH');

    expect(check.status).toBe('SKIPPED');
    expect(check.message).toContain('No approved vendor');
  });
});

describe('DUPLICATE', () => {
  const orionDuplicateOverrides = {
    vendorName: 'Orion IT Services',
    gstin: '29AABCO3456H1Z7',
    invoiceNumber: 'INV/45',
    invoiceDate: '2026-12-05',
    poNumber: 'PO-1003',
    lineItems: [
      { description: 'Annual support plan', quantity: 1, unitRate: 3000000, amount: 3000000 },
    ],
    subtotal: 3000000,
    tax: 540000,
    total: 3540000,
    bankAccount: '100000000003',
    ifsc: 'TEST0000003',
  };

  test('rejects INV/45 as a duplicate of approved INV-0045 and shows both numbers', () => {
    const result = runDecision(makeContext({}, orionDuplicateOverrides));
    const check = getCheck(result, 'DUPLICATE');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('REJECT');
    expect(check.message).toContain('INV/45 (normalised INV45)');
    expect(check.message).toContain('INV-0045 (normalised INV45)');
    expect(check.message).toContain('hist-inv-0045');
    expect(check.message).toContain('2026-12-05');
    expect(check.invoiceValue).toBe('INV/45 (normalised INV45)');
    expect(check.expectedValue).toContain('INV-0045 (normalised INV45)');
    expect(check.nextAction).toContain('Do not pay');
    expect(result.decision).toBe('REJECT');
  });

  test('never compares an invoice with itself', () => {
    const result = runDecision(
      makeContext({ invoiceId: 'hist-inv-0045' }, orionDuplicateOverrides),
    );

    expect(getCheck(result, 'DUPLICATE').status).toBe('PASS');
  });

  test('ignores rejected and correction requested invoices', () => {
    const fields = makeFields({ invoiceNumber: 'NOS-101' });
    const rejected = makeStoredInvoice(fields, { id: 'rej-1', decision: 'REJECT' });
    const correction = makeStoredInvoice(fields, {
      id: 'cor-1',
      decision: 'CORRECTION_REQUESTED',
    });
    const result = runDecision(makeContext({ invoices: [rejected, correction] }));

    expect(getCheck(result, 'DUPLICATE').status).toBe('PASS');
  });

  test('skips when the invoice number is missing', () => {
    const result = runDecision(makeContext({}, { invoiceNumber: null }));

    expect(getCheck(result, 'DUPLICATE').status).toBe('SKIPPED');
  });
});

describe('POSSIBLE_DUPLICATE', () => {
  test('holds an invoice with the same number as a held invoice', () => {
    const held = makeStoredInvoice(makeFields({ invoiceNumber: 'NOS-101' }), {
      id: 'held-1',
      decision: 'HOLD',
    });
    const result = runDecision(makeContext({ invoices: [held] }));
    const check = getCheck(result, 'POSSIBLE_DUPLICATE');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('HOLD');
    expect(check.message).toContain('already on hold as NOS-101');
    expect(check.message).toContain('held-1');
    expect(result.decision).toBe('HOLD');
  });

  test('holds the same vendor, total and date with a different number on an approved invoice', () => {
    const approved = makeStoredInvoice(
      makeFields({ invoiceNumber: 'NOS-999', invoiceDate: '2026-12-10' }),
      { id: 'app-1', decision: 'APPROVE', createdAt: '2026-12-09T09:00:00.000Z' },
    );
    const result = runDecision(makeContext({ invoices: [approved] }));
    const check = getCheck(result, 'POSSIBLE_DUPLICATE');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('NOS-999');
    expect(check.message).toContain('₹59,000.00');
    expect(check.message).toContain('2026-12-10');
    expect(check.message).toContain('approved');
  });

  test('holds a missing number when vendor, total and date match an approved invoice', () => {
    const approved = makeStoredInvoice(makeFields({ invoiceNumber: 'NOS-999' }), {
      id: 'app-1',
      decision: 'APPROVE',
    });
    const result = runDecision(makeContext({ invoices: [approved] }, { invoiceNumber: null }));

    expect(getCheck(result, 'POSSIBLE_DUPLICATE').status).toBe('FAIL');
  });

  test('does not flag the same number as an approved invoice here', () => {
    const approved = makeStoredInvoice(makeFields({ invoiceNumber: 'NOS-101' }), {
      id: 'app-1',
      decision: 'APPROVE',
    });
    const result = runDecision(makeContext({ invoices: [approved] }));

    expect(getCheck(result, 'POSSIBLE_DUPLICATE').status).toBe('PASS');
    expect(getCheck(result, 'DUPLICATE').status).toBe('FAIL');
  });

  test('ignores rejected and correction requested invoices', () => {
    const rejected = makeStoredInvoice(makeFields({ invoiceNumber: 'NOS-999' }), {
      id: 'rej-1',
      decision: 'REJECT',
    });
    const result = runDecision(makeContext({ invoices: [rejected] }));

    expect(getCheck(result, 'POSSIBLE_DUPLICATE').status).toBe('PASS');
  });

  test('skips when there is no number, total or date', () => {
    const result = runDecision(
      makeContext({}, { invoiceNumber: null, total: null, invoiceDate: null }),
    );

    expect(getCheck(result, 'POSSIBLE_DUPLICATE').status).toBe('SKIPPED');
  });
});

describe('PO_INVALID', () => {
  test('holds a missing PO and suggests the likely PO for the vendor', () => {
    const result = runDecision(makeContext({}, { poNumber: null }));
    const check = getCheck(result, 'PO_INVALID');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('HOLD');
    expect(check.message).toContain('PO number is missing');
    expect(check.message).toContain('Likely PO: PO-1001');
    expect(check.expectedValue).toBe('PO-1001');
    expect(result.decision).toBe('HOLD');
    expect(getCheck(result, 'ITEM_MISMATCH').status).toBe('SKIPPED');
    expect(getCheck(result, 'OVER_PO_LIMIT').status).toBe('SKIPPED');
  });

  test('suggests the PO whose item matches when the vendor has several POs', () => {
    const deskPo = makePo({
      poNumber: 'PO-1006',
      items: [{ description: 'Standing desk', quantity: 1, unitRatePaise: 2000000 }],
      totalPaise: 2360000,
    });
    const result = runDecision(
      makeContext(
        { purchaseOrders: [...seedPurchaseOrders, deskPo] },
        {
          poNumber: null,
          lineItems: [
            { description: 'Standing desk', quantity: 1, unitRate: 2000000, amount: 2000000 },
          ],
          subtotal: 2000000,
          tax: 360000,
          total: 2360000,
        },
      ),
    );
    const check = getCheck(result, 'PO_INVALID');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('Likely PO: PO-1006');
  });

  test('holds an unknown PO number', () => {
    const result = runDecision(makeContext({}, { poNumber: 'PO-9999' }));
    const check = getCheck(result, 'PO_INVALID');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('PO-9999 is not in the purchase order list');
  });

  test('holds another vendor PO', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          vendorName: 'Orion IT Services',
          gstin: '29AABCO3456H1Z7',
          poNumber: 'PO-1001',
          lineItems: [
            {
              description: 'Annual support plan',
              quantity: 1,
              unitRate: 3000000,
              amount: 3000000,
            },
          ],
          subtotal: 3000000,
          tax: 540000,
          total: 3540000,
          bankAccount: '100000000003',
          ifsc: 'TEST0000003',
        },
      ),
    );
    const check = getCheck(result, 'PO_INVALID');

    expect(check.status).toBe('FAIL');
    expect(check.message).toBe(
      'PO PO-1001 belongs to Nimbus Office Supplies, not Orion IT Services.',
    );
    expect(getCheck(result, 'ITEM_MISMATCH').status).toBe('SKIPPED');
  });
});

describe('ITEM_MISMATCH', () => {
  test('matches an item whose punctuation and word order differ from the PO', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Chair, Office.', quantity: 10, unitRate: 500000, amount: 5000000 },
          ],
        },
      ),
    );

    expect(getCheck(result, 'ITEM_MISMATCH').status).toBe('PASS');
  });

  test('holds an item that is not on the PO', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Office table', quantity: 10, unitRate: 500000, amount: 5000000 },
          ],
        },
      ),
    );
    const check = getCheck(result, 'ITEM_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('Item "Office table" is not on PO-1001');
    expect(result.decision).toBe('HOLD');
  });

  test('holds a unit rate above the PO rate', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Office chair', quantity: 10, unitRate: 500100, amount: 5001000 },
          ],
          subtotal: 5001000,
          tax: 900180,
          total: 5901180,
        },
      ),
    );
    const check = getCheck(result, 'ITEM_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('above the PO rate ₹5,000.00');
    expect(check.invoiceValue).toBe('₹5,001.00');
    expect(check.expectedValue).toBe('₹5,000.00');
  });

  test('holds a quantity above the PO quantity, including split lines', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: 'Office chair', quantity: 6, unitRate: 500000, amount: 3000000 },
            { description: 'Office chair', quantity: 5, unitRate: 500000, amount: 2500000 },
          ],
          subtotal: 5500000,
          tax: 990000,
          total: 6490000,
        },
      ),
    );
    const check = getCheck(result, 'ITEM_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('makes 11, above the PO quantity 10');
    expect(check.invoiceValue).toBe('11');
    expect(check.expectedValue).toBe('10');
  });

  test('counts quantities already approved on the PO across split invoices', () => {
    const result = runDecision(makeContext({}, makeSplitPoFields()));
    const check = getCheck(result, 'ITEM_MISMATCH');

    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('with 70 already approved, makes 115');
    expect(check.expectedValue).toBe('30');
    expect(check.nextAction).toContain('The buyer amends the PO');
    expect(failedCodes(result)).toEqual(['ITEM_MISMATCH', 'OVER_PO_LIMIT']);
  });

  test('holds tax above the rate built into the PO and allows one rupee of rounding', () => {
    const over = getCheck(
      runDecision(makeContext({}, { tax: 900101, total: 5900101 })),
      'ITEM_MISMATCH',
    );
    const rounded = getCheck(
      runDecision(makeContext({}, { tax: 900100, total: 5900100 })),
      'ITEM_MISMATCH',
    );

    expect(over.status).toBe('FAIL');
    expect(over.message).toContain('above the 18 percent built into PO-1001');
    expect(over.expectedValue).toBe('₹9,000.00');
    expect(rounded.status).toBe('PASS');
  });

  test('matches descriptions after lowercasing and collapsing spaces', () => {
    const result = runDecision(
      makeContext(
        {},
        {
          lineItems: [
            { description: '  office   CHAIR ', quantity: 10, unitRate: 500000, amount: 5000000 },
          ],
        },
      ),
    );

    expect(getCheck(result, 'ITEM_MISMATCH').status).toBe('PASS');
    expect(result.decision).toBe('APPROVE');
  });

  test('skips when the invoice has no line items and that skip blocks approval', () => {
    const result = runDecision(makeContext({}, { lineItems: [] }));
    const check = getCheck(result, 'ITEM_MISMATCH');

    expect(check.status).toBe('SKIPPED');
    expect(check.message).toContain('no line items');
    expect(failedCodes(result)).toEqual([]);
    expect(result.decision).toBe('HOLD');
  });

  test('skips when there is no valid PO', () => {
    const result = runDecision(makeContext({}, { poNumber: null }));

    expect(getCheck(result, 'ITEM_MISMATCH').status).toBe('SKIPPED');
  });
});

describe('CHARGE_NOT_ALLOWED', () => {
  test('holds a delivery charge on a PO that does not allow it', () => {
    const result = runDecision(makeContext({}, { delivery: 50000, total: 5950000 }));
    const check = getCheck(result, 'CHARGE_NOT_ALLOWED');

    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('HOLD');
    expect(check.message).toContain('delivery ₹500.00');
    expect(check.invoiceValue).toBe('delivery ₹500.00');
    expect(result.decision).toBe('HOLD');
  });

  test('holds packing or other charges too', () => {
    const packing = runDecision(makeContext({}, { packing: 10000, total: 5910000 }));
    const other = runDecision(makeContext({}, { otherCharges: 25000, total: 5925000 }));

    expect(getCheck(packing, 'CHARGE_NOT_ALLOWED').status).toBe('FAIL');
    expect(getCheck(other, 'CHARGE_NOT_ALLOWED').status).toBe('FAIL');
    expect(getCheck(other, 'CHARGE_NOT_ALLOWED').message).toContain('other charges ₹250.00');
  });

  test('passes when the PO allows extra charges', () => {
    const orders = seedPurchaseOrders.map((order) =>
      order.poNumber === 'PO-1001' ? { ...order, allowExtraCharges: true } : order,
    );
    const result = runDecision(
      makeContext({ purchaseOrders: orders }, { delivery: 500, total: 5900500 }),
    );

    expect(getCheck(result, 'CHARGE_NOT_ALLOWED').status).toBe('PASS');
    expect(result.decision).toBe('APPROVE');
  });

  test('skips when there is no valid PO', () => {
    const result = runDecision(makeContext({}, { poNumber: null }));

    expect(getCheck(result, 'CHARGE_NOT_ALLOWED').status).toBe('SKIPPED');
  });
});

describe('OVER_PO_LIMIT', () => {
  test('holds the split PO invoice with PO total, approved so far, tolerance, limit and excess', () => {
    const result = runDecision(makeContext({}, makeSplitPoFields()));
    const check = getCheck(result, 'OVER_PO_LIMIT');

    expect(failedCodes(result)).toEqual(['ITEM_MISMATCH', 'OVER_PO_LIMIT']);
    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('HOLD');
    expect(check.message).toContain('PO-1004 total is ₹1,18,000.00');
    expect(check.message).toContain('approved so far is ₹82,600.00');
    expect(check.message).toContain('tolerance is ₹1,000.00');
    expect(check.message).toContain('available limit is ₹36,400.00');
    expect(check.message).toContain('This invoice is ₹53,100.00');
    expect(check.message).toContain('₹16,700.00 over the limit');
    expect(check.invoiceValue).toBe('₹53,100.00');
    expect(check.expectedValue).toBe('₹36,400.00');
    expect(check.nextAction).toContain('buyer amends the PO or disputes');
    expect(result.decision).toBe('HOLD');
  });

  test('accepts a total equal to the available PO limit and rejects one rupee above', () => {
    const orders = [makePo({ poNumber: 'PO-1001', totalPaise: 2000000 })];
    const contextAtLimit = makeContext(
      { invoices: [], purchaseOrders: orders },
      { total: 2040000 },
    );
    const contextOneRupeeOver = makeContext(
      { invoices: [], purchaseOrders: orders },
      { total: 2040100 },
    );

    expect(getCheck(runDecision(contextAtLimit), 'OVER_PO_LIMIT').status).toBe('PASS');
    const over = getCheck(runDecision(contextOneRupeeOver), 'OVER_PO_LIMIT');
    expect(over.status).toBe('FAIL');
    expect(over.invoiceValue).toBe('₹20,401.00');
    expect(over.expectedValue).toBe('₹20,400.00');
  });

  test('uses the lower of the tolerance percentage and the cap', () => {
    expect(computeTolerance(5900000, DEFAULT_SETTINGS)).toBe(100000);
    expect(computeTolerance(2000000, DEFAULT_SETTINGS)).toBe(40000);
    expect(computeTolerance(5900000, { ...DEFAULT_SETTINGS, tolerancePercent: 10 })).toBe(100000);
  });

  test('sums only other approved invoices on the same PO', () => {
    const extraApproved = makeStoredInvoice(
      makeSplitPoFields({ invoiceNumber: 'DFC-071', total: 2000000 }),
      { id: 'approved-extra', decision: 'APPROVE' },
    );
    const held = makeStoredInvoice(
      makeSplitPoFields({ invoiceNumber: 'DFC-072', total: 2000000 }),
      { id: 'held-extra', decision: 'HOLD' },
    );
    const invoices = [...historyInvoices, extraApproved, held];
    const atAggregatedLimit = runDecision(
      makeContext({ invoices }, makeSplitPoFields({ total: 1640000 })),
    );
    const oneRupeeOver = runDecision(
      makeContext({ invoices }, makeSplitPoFields({ total: 1640100 })),
    );

    expect(getCheck(atAggregatedLimit, 'OVER_PO_LIMIT').status).toBe('PASS');
    const check = getCheck(oneRupeeOver, 'OVER_PO_LIMIT');
    expect(check.status).toBe('FAIL');
    expect(check.message).toContain('approved so far is ₹1,02,600.00');
    expect(check.message).toContain('available limit is ₹16,400.00');
  });

  test('skips without a valid PO or a total', () => {
    expect(getCheck(runDecision(makeContext({}, { poNumber: null })), 'OVER_PO_LIMIT').status).toBe(
      'SKIPPED',
    );
    expect(getCheck(runDecision(makeContext({}, { total: null })), 'OVER_PO_LIMIT').status).toBe(
      'SKIPPED',
    );
  });
});

describe('ABOVE_APPROVAL_LIMIT', () => {
  test('accepts a total equal to the approval limit and rejects one rupee above', () => {
    const atLimit = runDecision(
      makeContext({ settings: { ...DEFAULT_SETTINGS, approvalLimitPaise: 5900000 } }),
    );
    const oneRupeeAbove = runDecision(
      makeContext({ settings: { ...DEFAULT_SETTINGS, approvalLimitPaise: 5899900 } }),
    );

    expect(getCheck(atLimit, 'ABOVE_APPROVAL_LIMIT').status).toBe('PASS');
    expect(atLimit.decision).toBe('APPROVE');

    const check = getCheck(oneRupeeAbove, 'ABOVE_APPROVAL_LIMIT');
    expect(check.status).toBe('FAIL');
    expect(check.severity).toBe('HOLD');
    expect(check.invoiceValue).toBe('₹59,000.00');
    expect(check.expectedValue).toBe('₹58,999.00');
    expect(check.nextAction).toContain('manager');
    expect(oneRupeeAbove.decision).toBe('HOLD');
  });

  test('uses the default 5,00,000 rupee limit and manager next action', () => {
    const atDefault = runDecision(makeContext({}, { total: 50000000 }));
    const aboveDefault = runDecision(makeContext({}, { total: 50000100 }));
    const aboveCheck = getCheck(aboveDefault, 'ABOVE_APPROVAL_LIMIT');

    expect(getCheck(atDefault, 'ABOVE_APPROVAL_LIMIT').status).toBe('PASS');
    expect(aboveCheck.status).toBe('FAIL');
    expect(aboveCheck.message).toContain('₹5,00,001.00');
    expect(aboveCheck.message).toContain('₹5,00,000.00');
    expect(aboveCheck.message).toContain('manager approval');
  });

  test('skips when the total is missing', () => {
    const result = runDecision(makeContext({}, { total: null }));

    expect(getCheck(result, 'ABOVE_APPROVAL_LIMIT').status).toBe('SKIPPED');
  });
});
