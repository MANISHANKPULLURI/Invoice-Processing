import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import historyData from '../data/history.json' with { type: 'json' };
import purchaseOrdersData from '../data/purchase-orders.json' with { type: 'json' };
import vendorsData from '../data/vendors.json' with { type: 'json' };
import { runDecision, type DecisionResult } from '../src/rules/index';
import type { DocumentType, InvoiceFields } from '../src/schemas/invoice.schema';
import {
  DEFAULT_SETTINGS,
  purchaseOrderSchema,
  vendorSchema,
} from '../src/schemas/procurement.schema';
import {
  historyEntrySchema,
  invoiceSchema,
  type HistoryEntry,
  type Invoice,
} from '../src/schemas/workflow.schema';
import { readPdf } from '../src/services/pdf';
import {
  buildInvoiceFields,
  vendorProfile,
  type SampleInvoiceSpec,
  type SampleLayout,
  type SampleLineItemSpec,
} from './sample-defs';
import { buildInvoicePdf } from './sample-pdf';

const GST_PERCENT = 18;

const vendors = z.array(vendorSchema).parse(vendorsData);
const purchaseOrders = z.array(purchaseOrderSchema).parse(purchaseOrdersData);
const historyEntries = z.array(historyEntrySchema).parse(historyData);

const batchDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples', 'batch-50');

interface PricingInput {
  items: SampleLineItemSpec[];
  deliveryPaise?: number;
  packingPaise?: number;
  otherChargesPaise?: number;
  discountPaise?: number;
}

interface VendorDraft extends PricingInput {
  vendorId: string;
  layout: SampleLayout;
  invoiceNumber: string | null;
  invoiceDate: string;
  poNumber: string | null;
  title?: string;
  documentType?: DocumentType;
  bankAccount?: string | null;
  ifsc?: string | null;
  cgstPaise?: number;
  note?: string;
}

interface CustomDraft extends PricingInput {
  layout: SampleLayout;
  title: string;
  documentType: DocumentType;
  vendorName: string;
  gstin: string | null;
  addressLines: string[];
  invoiceNumber: string | null;
  invoiceDate: string;
  poNumber: string | null;
  bankAccount: string | null;
  ifsc: string | null;
  cgstPaise?: number;
  note?: string;
}

export interface ExpectedEntry {
  fileName: string;
  vendorName: string;
  invoiceNumber: string | null;
  poNumber: string | null;
  expectedDecision: 'APPROVE' | 'HOLD' | 'REJECT';
  expectedFailedChecks: string[];
}

/**
 * Builds one line item spec for a batch invoice.
 */
function item(description: string, quantity: number, unitRatePaise: number): SampleLineItemSpec {
  return { description, quantity, unitRatePaise };
}

/**
 * Computes 18 percent GST and the total for a priced invoice draft.
 */
function priceInvoice(input: PricingInput): { taxPaise: number; totalPaise: number } {
  const subtotal = input.items.reduce((sum, line) => sum + line.quantity * line.unitRatePaise, 0);
  const base =
    subtotal +
    (input.deliveryPaise ?? 0) +
    (input.packingPaise ?? 0) +
    (input.otherChargesPaise ?? 0) -
    (input.discountPaise ?? 0);
  const taxPaise = Math.round((base * GST_PERCENT) / 100);
  return { taxPaise, totalPaise: base + taxPaise };
}

/**
 * Builds a unique batch PDF file name from the position and invoice number.
 */
function nextFileName(invoiceNumber: string | null): string {
  const index = specs.length + 1;
  const slug =
    (invoiceNumber ?? 'scan')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'scan';
  return `${String(index).padStart(2, '0')}-${slug}.pdf`;
}

/**
 * Adds a batch invoice for an approved seed vendor, pricing GST automatically.
 */
function addSpec(draft: VendorDraft): void {
  const vendor = vendorProfile(draft.vendorId);
  const priced = priceInvoice(draft);
  specs.push({
    fileName: nextFileName(draft.invoiceNumber),
    layout: draft.layout,
    title: draft.title ?? 'TAX INVOICE',
    documentType: draft.documentType ?? 'TAX_INVOICE',
    vendorName: vendor.name,
    gstin: vendor.gstin,
    addressLines: vendor.addressLines,
    invoiceNumber: draft.invoiceNumber,
    invoiceDate: draft.invoiceDate,
    poNumber: draft.poNumber,
    items: draft.items,
    deliveryPaise: draft.deliveryPaise,
    packingPaise: draft.packingPaise,
    otherChargesPaise: draft.otherChargesPaise,
    discountPaise: draft.discountPaise,
    taxPaise: priced.taxPaise,
    cgstPaise: draft.cgstPaise,
    totalPaise: priced.totalPaise,
    bankAccount: draft.bankAccount === undefined ? vendor.bankAccount : draft.bankAccount,
    ifsc: draft.ifsc === undefined ? vendor.ifsc : draft.ifsc,
    note: draft.note,
  });
}

/**
 * Adds a batch invoice with explicit vendor details outside the approved vendor list.
 */
function addCustomSpec(draft: CustomDraft): void {
  const priced = priceInvoice(draft);
  specs.push({
    fileName: nextFileName(draft.invoiceNumber),
    ...draft,
    taxPaise: priced.taxPaise,
    totalPaise: priced.totalPaise,
  });
}

export const specs: SampleInvoiceSpec[] = [];

addSpec({
  vendorId: 'nimbus',
  layout: 'classic',
  invoiceNumber: 'NOS-401',
  invoiceDate: '2026-12-11',
  poNumber: 'PO-1001',
  items: [item('Office chair', 5, 500000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'scan',
  invoiceNumber: null,
  invoiceDate: '2026-12-09',
  poNumber: 'PO-1001',
  items: [item('Office chair', 5, 500000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'grid',
  invoiceNumber: 'NOS-402',
  invoiceDate: '2026-12-12',
  poNumber: 'PO-1001',
  items: [item('Office chair', 5, 500000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'classic',
  invoiceNumber: 'NOS-403',
  invoiceDate: '2026-12-12',
  poNumber: 'PO-1001',
  items: [item('Office chair', 1, 500000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'compact',
  invoiceNumber: 'NOS-404',
  invoiceDate: '2026-12-13',
  poNumber: 'PO-1001',
  items: [item('Office chair', 1, 500000)],
  bankAccount: '123456789012',
});
addSpec({
  vendorId: 'nimbus',
  layout: 'classic',
  title: 'PROFORMA INVOICE',
  documentType: 'PROFORMA',
  invoiceNumber: 'NOS-405',
  invoiceDate: '2026-12-14',
  poNumber: 'PO-1001',
  items: [item('Office chair', 1, 500000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'boxed',
  invoiceNumber: 'NOS-406',
  invoiceDate: '2026-12-15',
  poNumber: null,
  items: [item('Office chair', 1, 500000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'classic',
  invoiceNumber: 'NOS-408',
  invoiceDate: '2026-12-16',
  poNumber: 'PO-1001',
  items: [item('Office chair', 1, 550000)],
});
addSpec({
  vendorId: 'nimbus',
  layout: 'boxed',
  invoiceNumber: 'NOS-401',
  invoiceDate: '2026-12-11',
  poNumber: 'PO-1001',
  items: [item('Office chair', 5, 500000)],
});

addSpec({
  vendorId: 'kaveri',
  layout: 'grid',
  invoiceNumber: 'KAV-501',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 200, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'classic',
  invoiceNumber: 'KAV-502',
  invoiceDate: '2026-12-11',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 200, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'compact',
  invoiceNumber: 'KAV-503',
  invoiceDate: '2026-12-12',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 10, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'classic',
  invoiceNumber: 'KAV-501',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 200, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'classic',
  invoiceNumber: 'KAV-505',
  invoiceDate: '2026-12-14',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 200, 5000)],
  packingPaise: 50000,
});
addSpec({
  vendorId: 'kaveri',
  layout: 'centered',
  invoiceNumber: 'KAV-506',
  invoiceDate: '2026-12-15',
  poNumber: 'PO-1002',
  items: [item('Packing tape', 1, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'classic',
  invoiceNumber: 'KAV-508',
  invoiceDate: '2026-12-16',
  poNumber: 'PO-5555',
  items: [item('Corrugated box', 1, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'boxed',
  invoiceNumber: 'KAV-509',
  invoiceDate: '2026-12-17',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 10, 5000)],
  bankAccount: '444444444444',
});
addSpec({
  vendorId: 'kaveri',
  layout: 'compact',
  title: 'PROFORMA INVOICE',
  documentType: 'PROFORMA',
  invoiceNumber: 'KAV-510',
  invoiceDate: '2026-12-18',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 10, 5000)],
});
addSpec({
  vendorId: 'kaveri',
  layout: 'classic',
  title: 'CREDIT NOTE',
  documentType: 'CREDIT_NOTE',
  invoiceNumber: 'KAV-511',
  invoiceDate: '2026-12-19',
  poNumber: 'PO-1002',
  items: [item('Corrugated box', 5, 5000)],
});

addSpec({
  vendorId: 'orion',
  layout: 'classic',
  invoiceNumber: 'ORN-601',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1003',
  items: [item('Annual support plan', 1, 3000000)],
});
addSpec({
  vendorId: 'orion',
  layout: 'boxed',
  invoiceNumber: 'ORN-602',
  invoiceDate: '2026-12-12',
  poNumber: 'PO-1003',
  items: [item('Annual support plan', 1, 3000000)],
});
addSpec({
  vendorId: 'orion',
  layout: 'centered',
  invoiceNumber: 'ORN-603',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1003',
  items: [item('Annual support plan', 1, 3000000)],
});
addSpec({
  vendorId: 'orion',
  layout: 'classic',
  title: 'CREDIT NOTE',
  documentType: 'CREDIT_NOTE',
  invoiceNumber: 'CN-004',
  invoiceDate: '2026-12-13',
  poNumber: 'PO-1003',
  items: [item('Annual support plan', 1, 3000000)],
});
addSpec({
  vendorId: 'orion',
  layout: 'compact',
  invoiceNumber: 'ORN-605',
  invoiceDate: '2026-12-14',
  poNumber: 'PO-9999',
  items: [item('Annual support plan', 1, 3000000)],
});
addSpec({
  vendorId: 'orion',
  layout: 'classic',
  invoiceNumber: 'INV/0045',
  invoiceDate: '2026-12-05',
  poNumber: 'PO-1003',
  items: [item('Annual support plan', 1, 3000000)],
});
addSpec({
  vendorId: 'orion',
  layout: 'grid',
  invoiceNumber: 'ORN-606',
  invoiceDate: '2026-12-16',
  poNumber: 'PO-1003',
  items: [item('Annual support plan', 1, 3000000)],
  bankAccount: '555555555555',
});

addSpec({
  vendorId: 'deccan',
  layout: 'classic',
  invoiceNumber: 'DFC-701',
  invoiceDate: '2026-12-09',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'grid',
  invoiceNumber: 'DFC-702',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
  ifsc: null,
});
addSpec({
  vendorId: 'deccan',
  layout: 'centered',
  invoiceNumber: 'DFC-703',
  invoiceDate: '2026-12-11',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
  cgstPaise: 90000,
});
addSpec({
  vendorId: 'deccan',
  layout: 'compact',
  invoiceNumber: 'DFC-704',
  invoiceDate: '2026-12-12',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'classic',
  invoiceNumber: 'DFC-705',
  invoiceDate: '2026-12-13',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 1, 100000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'boxed',
  invoiceNumber: 'DFC-706',
  invoiceDate: '2026-12-14',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
  bankAccount: '888888888888',
});
addSpec({
  vendorId: 'deccan',
  layout: 'classic',
  invoiceNumber: 'DFC-707',
  invoiceDate: '2026-12-15',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 110000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'compact',
  invoiceNumber: 'DFC-708',
  invoiceDate: '2026-12-16',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 101, 100000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'centered',
  invoiceNumber: 'DFC-701',
  invoiceDate: '2026-12-09',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'classic',
  invoiceNumber: 'DFC-711',
  invoiceDate: '2026-12-09',
  poNumber: 'PO-1004',
  items: [item('Housekeeping shift', 10, 100000)],
});
addSpec({
  vendorId: 'deccan',
  layout: 'classic',
  invoiceNumber: 'DFC-713',
  invoiceDate: '2026-12-17',
  poNumber: 'PO-1001',
  items: [item('Housekeeping shift', 1, 100000)],
});

addSpec({
  vendorId: 'sahyadri',
  layout: 'boxed',
  invoiceNumber: 'SIT-801',
  invoiceDate: '2026-12-09',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 10, 700000)],
  bankAccount: '777777777777',
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'classic',
  invoiceNumber: 'SIT-802',
  invoiceDate: '2026-12-10',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 1, 750000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'centered',
  invoiceNumber: 'SIT-803',
  invoiceDate: '2026-12-11',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 5, 700000)],
  cgstPaise: 315000,
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'boxed',
  invoiceNumber: 'SIT-804',
  invoiceDate: '2026-12-12',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 5, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'compact',
  invoiceNumber: 'SIT-805',
  invoiceDate: '2026-12-13',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 1, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'classic',
  title: 'PAYMENT RECEIPT',
  documentType: 'RECEIPT',
  invoiceNumber: 'SIT-806',
  invoiceDate: '2026-12-14',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 1, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'grid',
  invoiceNumber: 'SIT-807',
  invoiceDate: '2026-12-15',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 5, 700000)],
  deliveryPaise: 50000,
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'compact',
  invoiceNumber: 'SIT-808',
  invoiceDate: '2026-12-16',
  poNumber: 'PO-1001',
  items: [item('Drill machine', 1, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'boxed',
  title: 'PROFORMA INVOICE',
  documentType: 'PROFORMA',
  invoiceNumber: 'SIT-811',
  invoiceDate: '2026-12-17',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 1, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'classic',
  invoiceNumber: 'SIT-812',
  invoiceDate: '2026-12-18',
  poNumber: 'PO-7777',
  items: [item('Drill machine', 1, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'classic',
  invoiceNumber: 'SIT-803',
  invoiceDate: '2026-12-11',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 5, 700000)],
});
addSpec({
  vendorId: 'sahyadri',
  layout: 'centered',
  invoiceNumber: 'SIT-814',
  invoiceDate: '2026-12-19',
  poNumber: 'PO-1005',
  items: [item('Drill machine', 5, 700000)],
  ifsc: 'TEST9999999',
});

addCustomSpec({
  layout: 'classic',
  title: 'TAX INVOICE',
  documentType: 'TAX_INVOICE',
  vendorName: 'Zenith Stationery',
  gstin: '29AABCZ9999Z1Z1',
  addressLines: ['4 Market Street', 'Chennai 600001'],
  invoiceNumber: 'UNK-900',
  invoiceDate: '2026-12-20',
  poNumber: 'PO-1001',
  items: [item('Office chair', 1, 500000)],
  bankAccount: '123456789012',
  ifsc: 'TEST0000009',
});

/**
 * Builds the stored invoice record used for later checks in the simulated batch.
 */
function buildProcessedInvoice(
  spec: SampleInvoiceSpec,
  fields: InvoiceFields,
  result: DecisionResult,
  index: number,
): Invoice {
  return invoiceSchema.parse({
    id: `batch-${String(index + 1).padStart(2, '0')}`,
    batchId: 'batch-50',
    fileName: spec.fileName,
    fileSizeBytes: 1024,
    sequence: index,
    submitterName: 'Demo batch',
    submitterEmail: 'ap@demo.example',
    createdAt: `2026-12-28T09:${String(index).padStart(2, '0')}:00.000Z`,
    status: 'DECIDED',
    decision: result.decision,
    reason: result.reason,
    nextAction: result.nextAction,
    fields,
    evidence: null,
    extractionSource: null,
    hasTextLayer: spec.layout !== 'scan',
    stages: [],
    checks: result.checks,
    reviews: [],
    audit: [],
  });
}

/**
 * Converts a seeded history entry into a stored invoice record.
 */
function buildHistoryInvoice(entry: HistoryEntry, index: number): Invoice {
  return invoiceSchema.parse({
    id: entry.id,
    batchId: 'seed-history',
    fileName: 'history-record',
    fileSizeBytes: 0,
    sequence: index,
    submitterName: 'Demo history',
    submitterEmail: 'ap@demo.example',
    createdAt: entry.approvedAt,
    status: 'DECIDED',
    decision: 'APPROVE',
    reason: entry.detail,
    nextAction: 'Ready for payment.',
    fields: entry.fields,
    evidence: null,
    extractionSource: null,
    hasTextLayer: null,
    stages: [],
    checks: [],
    reviews: [],
    audit: [
      { at: entry.approvedAt, actor: 'Seed', action: 'APPROVED_HISTORY', detail: entry.detail },
    ],
  });
}

/**
 * Runs invoices through the real rules engine in order, starting from the seeded history.
 */
export async function simulateSpecs(
  subset: SampleInvoiceSpec[],
  onPdf?: (spec: SampleInvoiceSpec, pdf: Buffer) => Promise<void>,
): Promise<ExpectedEntry[]> {
  const priorInvoices = historyEntries.map(buildHistoryInvoice);
  const entries: ExpectedEntry[] = [];
  for (const [index, spec] of subset.entries()) {
    const pdf = Buffer.from(await buildInvoicePdf(spec));
    if (onPdf) {
      await onPdf(spec, pdf);
    }
    const reading = await readPdf(pdf);
    const fields = buildInvoiceFields(spec);
    const result = runDecision({
      invoiceId: `batch-${String(index + 1).padStart(2, '0')}`,
      fields,
      hasTextLayer: reading.hasTextLayer,
      textLayer: reading.hasTextLayer ? reading.text : null,
      vendors,
      purchaseOrders,
      invoices: priorInvoices,
      settings: DEFAULT_SETTINGS,
    });
    const failedChecks = result.checks
      .filter((check) => check.status === 'FAIL')
      .map((check) => check.code);
    entries.push({
      fileName: spec.fileName,
      vendorName: spec.vendorName,
      invoiceNumber: spec.invoiceNumber,
      poNumber: spec.poNumber,
      expectedDecision: result.decision,
      expectedFailedChecks: failedChecks,
    });
    priorInvoices.push(buildProcessedInvoice(spec, fields, result, index));
  }
  return entries;
}

/**
 * Generates the 50 invoice PDFs and their expected decisions in processing order.
 */
async function main(): Promise<void> {
  if (specs.length !== 50) {
    throw new Error(`Expected 50 batch specs, found ${specs.length}`);
  }
  await rm(batchDir, { recursive: true, force: true });
  await mkdir(batchDir, { recursive: true });

  const entries = await simulateSpecs(specs, (spec, pdf) =>
    writeFile(join(batchDir, spec.fileName), pdf),
  );
  const summary: Record<'APPROVE' | 'HOLD' | 'REJECT', number> = { APPROVE: 0, HOLD: 0, REJECT: 0 };
  for (const entry of entries) {
    summary[entry.expectedDecision] += 1;
    console.log(
      `${entry.fileName} ${entry.expectedDecision} ${entry.expectedFailedChecks.join(',')}`,
    );
  }

  const expected = { count: entries.length, summary, invoices: entries };
  await writeFile(join(batchDir, 'expected.json'), `${JSON.stringify(expected, null, 2)}\n`);
  console.log(`Summary: ${JSON.stringify(summary)}`);
}

if (import.meta.main) {
  await main();
}
