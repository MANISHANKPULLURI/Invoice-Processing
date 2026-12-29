import historyData from '../data/history.json' with { type: 'json' };
import purchaseOrdersData from '../data/purchase-orders.json' with { type: 'json' };
import vendorsData from '../data/vendors.json' with { type: 'json' };
import type { CheckContext } from '../src/rules/check';
import { invoiceFieldsSchema, type InvoiceFields } from '../src/schemas/invoice.schema';
import {
  DEFAULT_SETTINGS,
  purchaseOrderSchema,
  vendorSchema,
  type PurchaseOrder,
} from '../src/schemas/procurement.schema';
import {
  historyEntrySchema,
  invoiceSchema,
  type HistoryEntry,
  type Invoice,
} from '../src/schemas/workflow.schema';
import { formatPaise } from '../src/utils/money';
import { z } from 'zod';

export const seedVendors = z.array(vendorSchema).parse(vendorsData);
export const seedPurchaseOrders = z.array(purchaseOrderSchema).parse(purchaseOrdersData);

/**
 * Builds clean invoice fields for a valid Nimbus invoice, with overrides.
 */
export function makeFields(overrides: Partial<InvoiceFields> = {}): InvoiceFields {
  return invoiceFieldsSchema.parse({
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
    ...overrides,
  });
}

/**
 * Builds a stored invoice record for duplicate and balance tests.
 */
export function makeStoredInvoice(
  fields: InvoiceFields,
  overrides: Partial<Invoice> = {},
): Invoice {
  return invoiceSchema.parse({
    id: 'stored-1',
    batchId: 'batch-1',
    fileName: 'invoice.pdf',
    fileSizeBytes: 1024,
    sequence: 0,
    submitterName: 'Asha Rao',
    submitterEmail: 'asha@company.example',
    createdAt: '2026-12-09T09:00:00.000Z',
    status: 'DECIDED',
    decision: 'APPROVE',
    reason: 'Seeded test invoice',
    nextAction: 'Ready for payment.',
    fields,
    evidence: null,
    extractionSource: null,
    hasTextLayer: true,
    stages: [],
    checks: [],
    reviews: [],
    audit: [],
    ...overrides,
  });
}

/**
 * Builds the approved history invoices from the seed data file.
 */
function buildHistoryInvoice(entry: HistoryEntry, sequence: number): Invoice {
  return makeStoredInvoice(entry.fields, {
    id: entry.id,
    batchId: 'seed-history',
    fileName: 'history-record',
    fileSizeBytes: 0,
    sequence,
    submitterName: 'Demo history',
    submitterEmail: 'ap@demo.example',
    createdAt: entry.approvedAt,
    audit: [
      { at: entry.approvedAt, actor: 'Seed', action: 'APPROVED_HISTORY', detail: entry.detail },
    ],
  });
}

const historyEntries = z.array(historyEntrySchema).parse(historyData);
export const historyInvoices: Invoice[] = historyEntries.map(buildHistoryInvoice);

/**
 * Builds a complete check context around the given field and context overrides.
 */
export function makeContext(
  contextOverrides: Partial<CheckContext> = {},
  fieldOverrides: Partial<InvoiceFields> = {},
): CheckContext {
  const fields = makeFields(fieldOverrides);
  const textLayer = [
    `TAX INVOICE`,
    `Invoice No: ${fields.invoiceNumber ?? 'not stated'}`,
    `Total: ${fields.total !== null ? formatPaise(fields.total) : 'not stated'}`,
    `Bank Account: ${fields.bankAccount ?? 'not stated'}`,
    `GSTIN: ${fields.gstin ?? 'not stated'}`,
  ].join('\n');
  return {
    invoiceId: 'inv-test',
    fields,
    hasTextLayer: true,
    textLayer,
    vendors: seedVendors,
    purchaseOrders: seedPurchaseOrders,
    invoices: historyInvoices,
    settings: DEFAULT_SETTINGS,
    ...contextOverrides,
  };
}

/**
 * Builds valid Deccan split-invoice fields for the DFC-088 edge case.
 */
export function makeSplitPoFields(overrides: Partial<InvoiceFields> = {}): InvoiceFields {
  return makeFields({
    vendorName: 'Deccan Facility Care',
    gstin: '36AABCD4567J1Z8',
    invoiceNumber: 'DFC-088',
    invoiceDate: '2026-12-15',
    poNumber: 'PO-1004',
    lineItems: [
      { description: 'Housekeeping shift', quantity: 45, unitRate: 100000, amount: 4500000 },
    ],
    subtotal: 4500000,
    tax: 810000,
    total: 5310000,
    bankAccount: '100000000004',
    ifsc: 'TEST0000004',
    ...overrides,
  });
}

/**
 * Builds an extra PO for tests.
 */
export function makePo(overrides: Partial<PurchaseOrder> = {}): PurchaseOrder {
  return purchaseOrderSchema.parse({
    poNumber: 'PO-2001',
    vendorId: 'nimbus',
    items: [{ description: 'Office chair', quantity: 10, unitRatePaise: 500000 }],
    totalPaise: 5900000,
    allowExtraCharges: false,
    ...overrides,
  });
}
