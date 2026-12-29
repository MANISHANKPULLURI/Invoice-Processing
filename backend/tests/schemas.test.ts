import { describe, expect, test } from 'bun:test';
import { checkResultSchema } from '../src/schemas/decision.schema';
import { invoiceFieldsSchema, rawInvoiceFieldsSchema } from '../src/schemas/invoice.schema';
import { DEFAULT_SETTINGS, settingsSchema, vendorSchema } from '../src/schemas/procurement.schema';
import { batchSchema, stageEventSchema } from '../src/schemas/workflow.schema';

const cleanFields = {
  documentType: 'TAX_INVOICE',
  vendorName: 'Nimbus Office Supplies',
  gstin: '36AABCN1234F1Z5',
  invoiceNumber: 'NOS-101',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1001',
  lineItems: [{ description: 'Office chair', quantity: 10, unitRate: 500000, amount: 5000000 }],
  subtotal: 5000000,
  delivery: null,
  packing: null,
  otherCharges: null,
  discount: null,
  tax: 900000,
  total: 5900000,
  currency: 'INR',
  bankAccount: '100000000001',
  ifsc: 'TEST0000001',
};

describe('invoice schemas', () => {
  test('accepts raw values as strings or null', () => {
    const parsed = rawInvoiceFieldsSchema.parse({
      documentType: 'TAX_INVOICE',
      vendorName: 'Nimbus Office Supplies',
      gstin: '36AABCN1234F1Z5',
      invoiceNumber: 'NOS-101',
      invoiceDate: '05/12/2026',
      poNumber: 'PO-1001',
      lineItems: [
        { description: 'Office chair', quantity: '10', unitRate: '5,000', amount: '50,000' },
      ],
      subtotal: '50,000.00',
      delivery: null,
      packing: null,
      otherCharges: null,
      discount: null,
      tax: '9,000.00',
      total: '59,000.00',
      currency: 'INR',
      bankAccount: '100000000001',
      ifsc: 'TEST0000001',
    });

    expect(parsed.total).toBe('59,000.00');
    expect(parsed.lineItems[0]?.quantity).toBe('10');
  });

  test('accepts clean fields with paise integers and ISO dates', () => {
    expect(invoiceFieldsSchema.parse(cleanFields).total).toBe(5900000);
  });

  test('rejects fractional paise and non ISO dates', () => {
    expect(invoiceFieldsSchema.safeParse({ ...cleanFields, total: 5900000.5 }).success).toBe(false);
    expect(
      invoiceFieldsSchema.safeParse({ ...cleanFields, invoiceDate: '05/12/2026' }).success,
    ).toBe(false);
  });

  test('allows null for every value not found on the document', () => {
    const parsed = invoiceFieldsSchema.parse({
      ...cleanFields,
      vendorName: null,
      gstin: null,
      invoiceNumber: null,
      invoiceDate: null,
      poNumber: null,
      lineItems: [],
      subtotal: null,
      tax: null,
      total: null,
      currency: null,
      bankAccount: null,
      ifsc: null,
    });

    expect(parsed.total).toBeNull();
    expect(parsed.lineItems).toEqual([]);
  });
});

describe('decision schemas', () => {
  test('a failed check needs a severity and a next action', () => {
    const base = {
      code: 'MISSING_FIELD',
      status: 'FAIL',
      message: 'Invoice number is missing',
      invoiceValue: null,
      expectedValue: 'Invoice number',
      nextAction: 'Ask the vendor for a numbered invoice',
    };

    expect(checkResultSchema.safeParse({ ...base, severity: null }).success).toBe(false);
    expect(
      checkResultSchema.safeParse({ ...base, severity: 'HOLD', nextAction: null }).success,
    ).toBe(false);
    expect(checkResultSchema.safeParse({ ...base, severity: 'HOLD' }).success).toBe(true);
  });

  test('a passing check cannot carry a severity', () => {
    const result = {
      code: 'ARITHMETIC',
      status: 'PASS',
      severity: 'HOLD',
      message: 'Items sum to the total',
      invoiceValue: null,
      expectedValue: null,
      nextAction: null,
    };

    expect(checkResultSchema.safeParse(result).success).toBe(false);
    expect(checkResultSchema.safeParse({ ...result, severity: null }).success).toBe(true);
  });

  test('a skipped check must explain why', () => {
    const result = {
      code: 'BANK_MISMATCH',
      status: 'SKIPPED',
      severity: null,
      message: '',
      invoiceValue: null,
      expectedValue: null,
      nextAction: null,
    };

    expect(checkResultSchema.safeParse(result).success).toBe(false);
    expect(
      checkResultSchema.safeParse({ ...result, message: 'No approved vendor to compare' }).success,
    ).toBe(true);
  });
});

describe('procurement and workflow schemas', () => {
  test('vendor requires a valid GSTIN and IFSC', () => {
    const vendor = {
      id: 'nimbus',
      name: 'Nimbus Office Supplies',
      gstin: '36AABCN1234F1Z5',
      email: 'billing@nimbus.example',
      phone: '+91-9000000001',
      bankAccount: '100000000001',
      ifsc: 'TEST0000001',
    };

    expect(vendorSchema.safeParse(vendor).success).toBe(true);
    expect(vendorSchema.safeParse({ ...vendor, gstin: 'invalid' }).success).toBe(false);
    expect(vendorSchema.safeParse({ ...vendor, ifsc: 'TEST1' }).success).toBe(false);
  });

  test('default settings match the brief', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual({
      tolerancePercent: 2,
      toleranceCapPaise: 100000,
      approvalLimitPaise: 50000000,
    });
  });

  test('stage events and batches validate', () => {
    expect(
      stageEventSchema.safeParse({
        stage: 'EXTRACT',
        status: 'PASSED',
        message: 'Extracted 18 fields',
        at: '2026-12-20T10:00:01.000Z',
      }).success,
    ).toBe(true);
    expect(
      batchSchema.safeParse({
        id: 'batch-1',
        submitterName: 'Asha Rao',
        submitterEmail: 'asha@company.example',
        createdAt: '2026-12-20T10:00:00.000Z',
        totalBytes: 2048,
        invoiceIds: ['inv-1'],
      }).success,
    ).toBe(true);
    expect(
      batchSchema.safeParse({
        id: 'batch-1',
        submitterName: 'Asha Rao',
        submitterEmail: 'not-an-email',
        createdAt: '2026-12-20T10:00:00.000Z',
        totalBytes: 2048,
        invoiceIds: ['inv-1'],
      }).success,
    ).toBe(false);
  });
});
