import { describe, expect, test } from 'bun:test';
import type { RawInvoiceFields } from '../src/schemas/invoice.schema';
import {
  cleanExtraction,
  cleanGstin,
  cleanIfsc,
  parseInvoiceDate,
  parseMoneyToPaise,
  parseQuantity,
} from '../src/utils/clean-extraction';

const rawFields: RawInvoiceFields = {
  documentType: 'TAX_INVOICE',
  vendorName: '  Nimbus Office Supplies ',
  gstin: '36 aabcn 1234 f1z5',
  invoiceNumber: 'NOS-101',
  invoiceDate: '10/12/2026',
  poNumber: 'PO-1001',
  lineItems: [
    { description: 'Office chair', quantity: '10', unitRate: 'Rs 5,000.00', amount: '50,000.00' },
  ],
  subtotal: '50,000.00',
  delivery: null,
  packing: null,
  otherCharges: null,
  discount: null,
  tax: '9,000.00',
  total: 'Rs 59,000.00',
  currency: 'inr',
  bankAccount: '1000 0000 0001',
  ifsc: 'test 0000001',
};

describe('money parsing', () => {
  test('parses Indian grouped amounts, prefixes and negatives into paise', () => {
    expect(parseMoneyToPaise('59,000.00')).toBe(5900000);
    expect(parseMoneyToPaise('Rs 1,18,000.00')).toBe(11800000);
    expect(parseMoneyToPaise('INR 45')).toBe(4500);
    expect(parseMoneyToPaise('₹ 1,000.50')).toBe(100050);
    expect(parseMoneyToPaise('1,234.5')).toBe(123450);
    expect(parseMoneyToPaise('(500.00)')).toBe(-50000);
    expect(parseMoneyToPaise('-250')).toBe(-25000);
    expect(parseMoneyToPaise('500.00 INR')).toBe(50000);
  });

  test('returns null for text that cannot be parsed as money', () => {
    expect(parseMoneyToPaise(null)).toBeNull();
    expect(parseMoneyToPaise('')).toBeNull();
    expect(parseMoneyToPaise('not a number')).toBeNull();
    expect(parseMoneyToPaise('12.345')).toBeNull();
    expect(parseMoneyToPaise('12abc')).toBeNull();
  });
});

describe('quantity parsing', () => {
  test('parses whole and decimal quantities and rejects other text', () => {
    expect(parseQuantity('10')).toBe(10);
    expect(parseQuantity('1,200')).toBe(1200);
    expect(parseQuantity('2.5')).toBe(2.5);
    expect(parseQuantity('ten')).toBeNull();
    expect(parseQuantity(null)).toBeNull();
  });
});

describe('date parsing', () => {
  test('reads slashes and dashes day first and accepts ISO and month names', () => {
    expect(parseInvoiceDate('05/12/2026')).toBe('2026-12-05');
    expect(parseInvoiceDate('5-12-2026')).toBe('2026-12-05');
    expect(parseInvoiceDate('05.12.2026')).toBe('2026-12-05');
    expect(parseInvoiceDate('2026-12-05')).toBe('2026-12-05');
    expect(parseInvoiceDate('5 December 2026')).toBe('2026-12-05');
    expect(parseInvoiceDate('05 Dec, 2026')).toBe('2026-12-05');
  });

  test('returns null for impossible or unreadable dates', () => {
    expect(parseInvoiceDate('31/02/2026')).toBeNull();
    expect(parseInvoiceDate('12/25/2026')).toBeNull();
    expect(parseInvoiceDate('yesterday')).toBeNull();
    expect(parseInvoiceDate(null)).toBeNull();
  });
});

describe('identifier cleaning', () => {
  test('uppercases and removes spaces from valid GSTIN and IFSC values', () => {
    expect(cleanGstin('36 aabcn 1234 f1z5')).toBe('36AABCN1234F1Z5');
    expect(cleanIfsc('test 0000001')).toBe('TEST0000001');
  });

  test('returns null for identifiers that do not match the format', () => {
    expect(cleanGstin('36AABCN1234F1Z')).toBeNull();
    expect(cleanGstin(null)).toBeNull();
    expect(cleanIfsc('TEST00001')).toBeNull();
    expect(cleanIfsc('12345678901')).toBeNull();
  });
});

describe('cleaning an AI extraction', () => {
  test('cleans values into paise, ISO dates and identifiers while keeping evidence', () => {
    const { fields, evidence } = cleanExtraction(rawFields, {
      vendorName: 'Nimbus Office Supplies',
      gstin: '36AABCN1234F1Z5',
      invoiceNumber: 'NOS-101',
      invoiceDate: '10/12/2026',
      total: 'Rs 59,000.00',
      bankAccount: '100000000001',
      ifsc: 'TEST0000001',
    });
    expect(fields.vendorName).toBe('Nimbus Office Supplies');
    expect(fields.gstin).toBe('36AABCN1234F1Z5');
    expect(fields.invoiceDate).toBe('2026-12-10');
    expect(fields.currency).toBe('INR');
    expect(fields.total).toBe(5900000);
    expect(fields.tax).toBe(900000);
    expect(fields.bankAccount).toBe('100000000001');
    expect(fields.ifsc).toBe('TEST0000001');
    expect(fields.lineItems).toEqual([
      { description: 'Office chair', quantity: 10, unitRate: 500000, amount: 5000000 },
    ]);
    expect(evidence.total).toBe('Rs 59,000.00');
    expect(evidence.invoiceDate).toBe('10/12/2026');
  });

  test('turns unparseable values into null but keeps their evidence', () => {
    const { fields, evidence } = cleanExtraction(
      { ...rawFields, total: 'nineteen thousand', invoiceDate: 'someday', gstin: 'bad' },
      { total: 'nineteen thousand', invoiceDate: 'someday', gstin: 'bad', delivery: 'ghost' },
    );
    expect(fields.total).toBeNull();
    expect(fields.invoiceDate).toBeNull();
    expect(fields.gstin).toBeNull();
    expect(evidence.total).toBe('nineteen thousand');
    expect(evidence.invoiceDate).toBe('someday');
    expect(evidence.gstin).toBe('bad');
    expect(evidence.delivery).toBeUndefined();
  });
});

describe('currency cleaning', () => {
  /**
   * Cleans one currency string through the full extraction cleaner.
   */
  function currencyOf(value: string | null): string | null {
    return cleanExtraction({ ...rawFields, currency: value }, {}).fields.currency;
  }

  test('turns every common way of writing the rupee into INR', () => {
    for (const written of [
      'INR',
      'inr',
      'Rs',
      'RS',
      'Rs.',
      'rs .',
      'Rupees',
      'Rupee',
      '\u20B9',
      ' INR ',
    ]) {
      expect(currencyOf(written)).toBe('INR');
    }
  });

  test('keeps other currencies so the rules can hold them', () => {
    expect(currencyOf('usd')).toBe('USD');
    expect(currencyOf('EUR')).toBe('EUR');
  });

  test('leaves a missing currency empty when no amount names one', () => {
    const plain = { ...rawFields, subtotal: '50,000.00', total: '59,000.00' };

    expect(cleanExtraction({ ...plain, currency: null }, {}).fields.currency).toBeNull();
    expect(cleanExtraction({ ...plain, currency: '  ' }, {}).fields.currency).toBeNull();
  });

  test('reads the currency from the symbol in the total when the field is empty', () => {
    const dollars = { ...rawFields, currency: null, subtotal: '$1,000.00', total: '$1,180.50' };
    const result = cleanExtraction(dollars, {}).fields;

    expect(result.currency).toBe('USD');
    expect(result.total).toBe(118050);
  });
});
