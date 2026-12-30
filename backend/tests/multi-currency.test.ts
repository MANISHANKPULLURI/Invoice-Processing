import { describe, expect, test } from 'bun:test';
import { runDecision, type DecisionResult } from '../src/rules/index';
import type { CheckResult } from '../src/schemas/decision.schema';
import type { InvoiceFields, RawInvoiceFields } from '../src/schemas/invoice.schema';
import { cleanExtraction } from '../src/utils/clean-extraction';
import {
  makeContext,
  makeFields,
  makePo,
  makeStoredInvoice,
  seedPurchaseOrders,
  seedVendors,
} from './rules-fixtures';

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

const northwind = {
  id: 'ven-us-1',
  name: 'Northwind Labs Inc',
  gstin: null,
  email: 'ap@northwind.example',
  phone: '+1-555-0100',
  bankAccount: 'GB29NWBK60161331926819',
  ifsc: 'NWBKGB2L',
};

const usdPo = makePo({
  poNumber: 'PO-2001',
  vendorId: 'ven-us-1',
  items: [{ description: 'Annual licence', quantity: 1, unitRatePaise: 1000000 }],
  totalPaise: 1000000,
  currency: 'USD',
});

/**
 * Builds a clean USD invoice from a vendor that has no GSTIN and banks abroad.
 */
function usdFields(overrides: Partial<InvoiceFields> = {}): InvoiceFields {
  const total = overrides.total ?? 1000000;
  return makeFields({
    vendorName: 'Northwind Labs Inc',
    gstin: null,
    invoiceNumber: 'NW-77',
    poNumber: 'PO-2001',
    lineItems: [{ description: 'Annual licence', quantity: 1, unitRate: 1000000, amount: total }],
    subtotal: total,
    tax: 0,
    total,
    currency: 'USD',
    bankAccount: 'GB29NWBK60161331926819',
    ifsc: null,
    ...overrides,
  });
}

/**
 * Builds a check context with the foreign vendor and its USD purchase order added.
 */
function foreignContext(
  fieldOverrides: Partial<InvoiceFields> = {},
  contextOverrides: Parameters<typeof makeContext>[0] = {},
) {
  const fields = usdFields(fieldOverrides);
  return {
    ...makeContext({
      vendors: [...seedVendors, northwind],
      purchaseOrders: [...seedPurchaseOrders, usdPo],
      ...contextOverrides,
    }),
    fields,
    textLayer: `INVOICE NW-77 Total: $${(fields.total ?? 0) / 100} IBAN ${fields.bankAccount ?? ''}`,
  };
}

describe('a foreign vendor with no GSTIN and no IFSC', () => {
  test('passes every check against its own USD purchase order, and waits for a person only on the rupee approval limit', () => {
    const result = runDecision(foreignContext());
    const notPassed = result.checks.filter((check) => check.status !== 'PASS');

    expect(notPassed.map((check) => `${check.code}:${check.status}`)).toEqual([
      'ABOVE_APPROVAL_LIMIT:SKIPPED',
    ]);
    expect(result.decision).toBe('HOLD');
    expect(result.reason).toContain('approval limit is set in rupees');
  });

  test('is held, not wrongly approved, when the invoice is over the USD PO', () => {
    const result = runDecision(foreignContext({ total: 1000001 }));
    const over = getCheck(result, 'OVER_PO_LIMIT');

    expect(over.status).toBe('FAIL');
    expect(over.message).toContain('$10,000.00');
    expect(over.message).toContain('$0.01');
    expect(over.message).not.toContain('\u20B9');
    expect(result.decision).toBe('HOLD');
  });

  test('still needs a bank account, but not an IFSC', () => {
    const missing = getCheck(runDecision(foreignContext({ bankAccount: null })), 'MISSING_FIELD');

    expect(missing.status).toBe('FAIL');
    expect(missing.message).toContain('bank account');
    expect(missing.message).not.toContain('IFSC');
  });

  test('catches a changed IBAN as a fraud risk', () => {
    const result = runDecision(foreignContext({ bankAccount: 'GB82WEST12345698765432' }));

    expect(getCheck(result, 'BANK_MISMATCH').status).toBe('FAIL');
    expect(result.fraud).toBe(true);
  });
});

describe('a foreign invoice against an INR purchase order or an unknown vendor', () => {
  test('is held for a person because the rupee PO and limit cannot be compared with dollars', () => {
    const result = runDecision(makeContext({}, { currency: 'USD', ifsc: null }));

    expect(getCheck(result, 'OVER_PO_LIMIT').status).toBe('SKIPPED');
    expect(getCheck(result, 'OVER_PO_LIMIT').message).toContain('No exchange rate');
    expect(getCheck(result, 'ITEM_MISMATCH').status).toBe('SKIPPED');
    expect(getCheck(result, 'ABOVE_APPROVAL_LIMIT').status).toBe('SKIPPED');
    expect(result.decision).toBe('HOLD');
  });

  test('holds an unknown foreign vendor as an unknown vendor', () => {
    const result = runDecision(
      makeContext(
        {},
        { vendorName: 'Contoso Ltd', gstin: null, currency: 'EUR', poNumber: null, ifsc: null },
      ),
    );

    expect(getCheck(result, 'UNKNOWN_VENDOR').status).toBe('FAIL');
    expect(result.decision).toBe('HOLD');
  });

  test('does not call a currency invalid just because it is not the rupee, but refuses an unknown code', () => {
    expect(getCheck(runDecision(foreignContext()), 'INVALID_VALUE').status).toBe('PASS');
    expect(
      getCheck(runDecision(makeContext({}, { currency: 'XYZ' })), 'INVALID_VALUE').status,
    ).toBe('FAIL');
  });
});

describe('invoice numbers with several zero-padded parts', () => {
  test('are found in the PDF text even when a middle or last part starts with zero', () => {
    const context = makeContext(
      {
        textLayer:
          'TAX INVOICE\nInvoice No: NW-2026-014\nTotal: \u20B959,000.00\nBank Account: 100000000001',
      },
      { invoiceNumber: 'NW-2026-014' },
    );

    expect(getCheck(runDecision(context), 'TEXT_MISMATCH').status).toBe('PASS');
  });
});

describe('calculations never mix currencies', () => {
  test('an approved rupee invoice on a PO number is not counted against a dollar invoice on the same PO', () => {
    const rupeeApproved = makeStoredInvoice(
      makeFields({
        poNumber: 'PO-2001',
        total: 5900000,
        currency: 'INR',
        vendorName: 'Northwind Labs Inc',
        gstin: null,
      }),
      { id: 'inr-1', decision: 'APPROVE' },
    );
    const result = runDecision(foreignContext({}, { invoices: [rupeeApproved] }));

    expect(getCheck(result, 'OVER_PO_LIMIT').status).toBe('PASS');
  });

  test('two dollar invoices on one USD PO do count together', () => {
    const earlier = makeStoredInvoice(usdFields({ invoiceNumber: 'NW-70', total: 600000 }), {
      id: 'usd-1',
      decision: 'APPROVE',
    });
    const result = runDecision(foreignContext({ total: 600000 }, { invoices: [earlier] }));

    expect(getCheck(result, 'OVER_PO_LIMIT').status).toBe('FAIL');
  });

  test('a yen invoice treats one yen as the rounding allowance, not one hundred', () => {
    const yen = (total: number) =>
      runDecision(
        makeContext(
          {},
          { currency: 'JPY', subtotal: 1000, tax: 100, total, lineItems: [], ifsc: null },
        ),
      );

    expect(getCheck(yen(1101), 'ARITHMETIC').status).toBe('PASS');
    expect(getCheck(yen(1102), 'ARITHMETIC').status).toBe('FAIL');
  });

  test('the same total in two currencies is not a possible duplicate', () => {
    const rupee = makeStoredInvoice(makeFields({ invoiceNumber: 'OTHER-1', total: 5900000 }), {
      id: 'dup-1',
    });
    const dollar = runDecision(makeContext({ invoices: [rupee] }, { currency: 'USD', ifsc: null }));

    expect(getCheck(dollar, 'POSSIBLE_DUPLICATE').status).toBe('PASS');
  });
});

describe('reading amounts from a foreign invoice', () => {
  const raw = (overrides: Partial<RawInvoiceFields>): RawInvoiceFields => ({
    documentType: 'TAX_INVOICE',
    vendorName: 'Northwind Labs Inc',
    gstin: 'EIN 12-3456789',
    invoiceNumber: 'NW-77',
    invoiceDate: '10 Dec 2026',
    poNumber: null,
    lineItems: [],
    subtotal: '$9,000.00',
    delivery: null,
    packing: null,
    otherCharges: null,
    discount: null,
    tax: '$900.00',
    total: '$9,900.00',
    currency: null,
    bankAccount: 'GB29 NWBK 6016 1331 9268 19',
    ifsc: 'NWBKGB2L',
    ...overrides,
  });

  test('keeps the dollar amounts in cents, finds the currency, drops the foreign tax id, and keeps IBAN and BIC', () => {
    const { fields } = cleanExtraction(raw({}), {});

    expect(fields.currency).toBe('USD');
    expect(fields.total).toBe(990000);
    expect(fields.subtotal).toBe(900000);
    expect(fields.gstin).toBeNull();
    expect(fields.bankAccount).toBe('GB29NWBK60161331926819');
    expect(fields.ifsc).toBe('NWBKGB2L');
  });

  test('reads European separators and a yen total without decimals', () => {
    const euro = cleanExtraction(
      raw({ currency: 'EUR', subtotal: '1.000,00', tax: '190,00', total: '1.190,00' }),
      {},
    ).fields;
    const yen = cleanExtraction(
      raw({ currency: 'JPY', subtotal: '10,000', tax: '1,000', total: '11,000' }),
      {},
    ).fields;

    expect(euro.total).toBe(119000);
    expect(yen.total).toBe(11000);
  });

  test('a rupee invoice still needs a real IFSC and drops a BIC', () => {
    const { fields } = cleanExtraction(raw({ currency: 'INR', ifsc: 'NWBKGB2L' }), {});

    expect(fields.ifsc).toBeNull();
  });
});
