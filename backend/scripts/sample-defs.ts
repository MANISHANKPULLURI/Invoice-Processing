import { z } from 'zod';
import vendorsData from '../data/vendors.json' with { type: 'json' };
import type { SavedExtractionFile } from '../src/schemas/extraction-file.schema';
import {
  invoiceFieldsSchema,
  type DocumentType,
  type Evidence,
  type InvoiceFields,
} from '../src/schemas/invoice.schema';
import { vendorSchema } from '../src/schemas/procurement.schema';
import { formatRupeeAmount } from '../src/utils/money';

export type SampleLayout = 'classic' | 'grid' | 'centered' | 'boxed' | 'compact' | 'scan';

export interface SampleLineItemSpec {
  description: string;
  quantity: number;
  unitRatePaise: number;
}

export interface SampleInvoiceSpec {
  fileName: string;
  layout: SampleLayout;
  title: string;
  documentType: DocumentType;
  vendorName: string;
  gstin: string | null;
  addressLines: string[];
  invoiceNumber: string | null;
  invoiceDate: string;
  poNumber: string | null;
  items: SampleLineItemSpec[];
  deliveryPaise?: number;
  packingPaise?: number;
  otherChargesPaise?: number;
  discountPaise?: number;
  taxPaise: number;
  cgstPaise?: number;
  sgstPaise?: number;
  totalPaise: number;
  bankAccount: string | null;
  ifsc: string | null;
  note?: string;
}

export interface DefinedSample extends SampleInvoiceSpec {
  expectedDecision: 'APPROVE' | 'HOLD' | 'REJECT';
  expectedFailedChecks: string[];
}

interface VendorProfile {
  id: string;
  name: string;
  gstin: string;
  bankAccount: string;
  ifsc: string;
  addressLines: string[];
}

const vendors = z.array(vendorSchema).parse(vendorsData);

const ADDRESSES: Record<string, string[]> = {
  nimbus: ['14 Residency Road', 'Bengaluru 560025'],
  kaveri: ['8 Industrial Layout', 'Mysuru 570008'],
  orion: ['22 Hitech Avenue', 'Hyderabad 500081'],
  deccan: ['5 Shivaji Nagar', 'Pune 411005'],
  sahyadri: ['31 MIDC Estate', 'Nashik 422007'],
};

/**
 * Returns the vendor master record with a fictional address for sample PDFs.
 */
export function vendorProfile(id: string): VendorProfile {
  const vendor = vendors.find((candidate) => candidate.id === id);
  if (!vendor) {
    throw new Error(`Unknown vendor id: ${id}`);
  }
  return {
    id: vendor.id,
    name: vendor.name,
    gstin: vendor.gstin ?? '',
    bankAccount: vendor.bankAccount,
    ifsc: vendor.ifsc,
    addressLines: ADDRESSES[id] ?? [],
  };
}

/**
 * Formats an ISO date as DD/MM/YYYY for printing on a document.
 */
export function printedDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Computes the paise amount of a line item from quantity and unit rate.
 */
export function lineItemAmountPaise(item: SampleLineItemSpec): number {
  return item.quantity * item.unitRatePaise;
}

/**
 * Builds the cleaned invoice fields represented by a sample spec.
 */
export function buildInvoiceFields(spec: SampleInvoiceSpec): InvoiceFields {
  const lineItems = spec.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitRate: item.unitRatePaise,
    amount: lineItemAmountPaise(item),
  }));
  const subtotal = lineItems.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  return invoiceFieldsSchema.parse({
    documentType: spec.documentType,
    vendorName: spec.vendorName,
    gstin: spec.gstin,
    invoiceNumber: spec.invoiceNumber,
    invoiceDate: spec.invoiceDate,
    poNumber: spec.poNumber,
    lineItems,
    subtotal,
    delivery: spec.deliveryPaise ?? null,
    packing: spec.packingPaise ?? null,
    otherCharges: spec.otherChargesPaise ?? null,
    discount: spec.discountPaise ?? null,
    tax: spec.taxPaise,
    total: spec.totalPaise,
    currency: 'INR',
    bankAccount: spec.bankAccount,
    ifsc: spec.ifsc,
  });
}

/**
 * Builds evidence strings copied from what the sample PDF prints.
 */
export function buildEvidence(spec: SampleInvoiceSpec): Evidence {
  const fields = buildInvoiceFields(spec);
  const evidence: Evidence = {
    documentType: spec.title,
    currency: 'INR',
  };
  if (fields.vendorName !== null) {
    evidence.vendorName = fields.vendorName;
  }
  if (fields.gstin !== null) {
    evidence.gstin = fields.gstin;
  }
  if (fields.invoiceNumber !== null) {
    evidence.invoiceNumber = fields.invoiceNumber;
  }
  if (fields.invoiceDate !== null) {
    evidence.invoiceDate = printedDate(fields.invoiceDate);
  }
  if (fields.poNumber !== null) {
    evidence.poNumber = fields.poNumber;
  }
  if (fields.lineItems.length > 0) {
    evidence.lineItems = fields.lineItems
      .map((item) => {
        const rate = formatRupeeAmount(item.unitRate ?? 0);
        const amount = formatRupeeAmount(item.amount ?? 0);
        return `${item.description ?? ''} ${item.quantity ?? ''} ${rate} ${amount}`.trim();
      })
      .join('; ');
  }
  const moneyFields: Array<[string, number | null]> = [
    ['subtotal', fields.subtotal],
    ['delivery', fields.delivery],
    ['packing', fields.packing],
    ['otherCharges', fields.otherCharges],
    ['discount', fields.discount],
    ['tax', fields.tax],
    ['total', fields.total],
  ];
  for (const [key, value] of moneyFields) {
    if (value !== null) {
      evidence[key] = formatRupeeAmount(value);
    }
  }
  if (fields.bankAccount !== null) {
    evidence.bankAccount = fields.bankAccount;
  }
  if (fields.ifsc !== null) {
    evidence.ifsc = fields.ifsc;
  }
  return evidence;
}

/**
 * Builds the saved extraction file for a generated sample PDF.
 */
export function buildSavedExtraction(spec: SampleInvoiceSpec, sha256: string): SavedExtractionFile {
  return {
    fileName: spec.fileName,
    sha256,
    hasTextLayer: spec.layout !== 'scan',
    fields: buildInvoiceFields(spec),
    evidence: buildEvidence(spec),
  };
}

const nimbus = vendorProfile('nimbus');
const kaveri = vendorProfile('kaveri');
const orion = vendorProfile('orion');
const deccan = vendorProfile('deccan');
const sahyadri = vendorProfile('sahyadri');

export const baseSamples: DefinedSample[] = [
  {
    fileName: '01-clean.pdf',
    layout: 'classic',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: nimbus.name,
    gstin: nimbus.gstin,
    addressLines: nimbus.addressLines,
    invoiceNumber: 'NOS-101',
    invoiceDate: '2026-12-10',
    poNumber: 'PO-1001',
    items: [{ description: 'Office chair', quantity: 10, unitRatePaise: 500000 }],
    taxPaise: 900000,
    totalPaise: 5900000,
    bankAccount: nimbus.bankAccount,
    ifsc: nimbus.ifsc,
    expectedDecision: 'APPROVE',
    expectedFailedChecks: [],
  },
  {
    fileName: '02-scan-no-number.pdf',
    layout: 'scan',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: kaveri.name,
    gstin: kaveri.gstin,
    addressLines: kaveri.addressLines,
    invoiceNumber: null,
    invoiceDate: '2026-12-12',
    poNumber: 'PO-1002',
    items: [{ description: 'Corrugated box', quantity: 400, unitRatePaise: 5000 }],
    taxPaise: 360000,
    totalPaise: 2360000,
    bankAccount: kaveri.bankAccount,
    ifsc: kaveri.ifsc,
    expectedDecision: 'HOLD',
    expectedFailedChecks: ['MISSING_FIELD'],
  },
  {
    fileName: '03-duplicate.pdf',
    layout: 'classic',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: orion.name,
    gstin: orion.gstin,
    addressLines: orion.addressLines,
    invoiceNumber: 'INV/45',
    invoiceDate: '2026-12-05',
    poNumber: 'PO-1003',
    items: [{ description: 'Annual support plan', quantity: 1, unitRatePaise: 3000000 }],
    taxPaise: 540000,
    totalPaise: 3540000,
    bankAccount: orion.bankAccount,
    ifsc: orion.ifsc,
    expectedDecision: 'REJECT',
    expectedFailedChecks: ['DUPLICATE', 'ITEM_MISMATCH', 'OVER_PO_LIMIT'],
  },
  {
    fileName: '04-split-po.pdf',
    layout: 'classic',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: deccan.name,
    gstin: deccan.gstin,
    addressLines: deccan.addressLines,
    invoiceNumber: 'DFC-088',
    invoiceDate: '2026-12-15',
    poNumber: 'PO-1004',
    items: [{ description: 'Housekeeping shift', quantity: 45, unitRatePaise: 100000 }],
    taxPaise: 810000,
    totalPaise: 5310000,
    bankAccount: deccan.bankAccount,
    ifsc: deccan.ifsc,
    expectedDecision: 'HOLD',
    expectedFailedChecks: ['ITEM_MISMATCH', 'OVER_PO_LIMIT'],
  },
  {
    fileName: '05-bank-change.pdf',
    layout: 'classic',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: sahyadri.name,
    gstin: sahyadri.gstin,
    addressLines: sahyadri.addressLines,
    invoiceNumber: 'SIT-220',
    invoiceDate: '2026-12-16',
    poNumber: 'PO-1005',
    items: [{ description: 'Drill machine', quantity: 10, unitRatePaise: 700000 }],
    taxPaise: 1260000,
    totalPaise: 8260000,
    bankAccount: '999999999999',
    ifsc: sahyadri.ifsc,
    expectedDecision: 'HOLD',
    expectedFailedChecks: ['BANK_MISMATCH'],
  },
  {
    fileName: '06-extra-kaveri-grid.pdf',
    layout: 'grid',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: kaveri.name,
    gstin: kaveri.gstin,
    addressLines: kaveri.addressLines,
    invoiceNumber: 'KAV-210',
    invoiceDate: '2026-12-14',
    poNumber: 'PO-1002',
    items: [{ description: 'Corrugated box', quantity: 400, unitRatePaise: 5000 }],
    taxPaise: 360000,
    totalPaise: 2360000,
    bankAccount: kaveri.bankAccount,
    ifsc: kaveri.ifsc,
    note: 'Dispatch by road. Goods once sold are not returnable.',
    expectedDecision: 'APPROVE',
    expectedFailedChecks: [],
  },
  {
    fileName: '07-extra-sahyadri-centered.pdf',
    layout: 'centered',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: sahyadri.name,
    gstin: sahyadri.gstin,
    addressLines: sahyadri.addressLines,
    invoiceNumber: 'SIT-221',
    invoiceDate: '2026-12-18',
    poNumber: 'PO-1005',
    items: [{ description: 'Drill machine', quantity: 10, unitRatePaise: 700000 }],
    taxPaise: 1260000,
    cgstPaise: 630000,
    sgstPaise: 630000,
    totalPaise: 8260000,
    bankAccount: sahyadri.bankAccount,
    ifsc: sahyadri.ifsc,
    expectedDecision: 'APPROVE',
    expectedFailedChecks: [],
  },
  {
    fileName: '08-extra-orion-boxed.pdf',
    layout: 'boxed',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: orion.name,
    gstin: orion.gstin,
    addressLines: orion.addressLines,
    invoiceNumber: 'ORN-330',
    invoiceDate: '2026-12-20',
    poNumber: 'PO-1003',
    items: [{ description: 'Annual support plan', quantity: 1, unitRatePaise: 3000000 }],
    taxPaise: 540000,
    totalPaise: 3540000,
    bankAccount: orion.bankAccount,
    ifsc: orion.ifsc,
    note: 'Payment due within 15 days.',
    expectedDecision: 'HOLD',
    expectedFailedChecks: ['ITEM_MISMATCH', 'OVER_PO_LIMIT'],
  },
  {
    fileName: '09-extra-deccan-compact.pdf',
    layout: 'compact',
    title: 'TAX INVOICE',
    documentType: 'TAX_INVOICE',
    vendorName: deccan.name,
    gstin: deccan.gstin,
    addressLines: deccan.addressLines,
    invoiceNumber: 'DFC-089',
    invoiceDate: '2026-12-19',
    poNumber: 'PO-1004',
    items: [{ description: 'HOUSEKEEPING SHIFT', quantity: 25, unitRatePaise: 100000 }],
    taxPaise: 450000,
    totalPaise: 2950000,
    bankAccount: deccan.bankAccount,
    ifsc: deccan.ifsc,
    expectedDecision: 'APPROVE',
    expectedFailedChecks: [],
  },
];
