import { z } from 'zod';
import historyData from '../../data/history.json' with { type: 'json' };
import purchaseOrdersData from '../../data/purchase-orders.json' with { type: 'json' };
import vendorsData from '../../data/vendors.json' with { type: 'json' };
import type { SeedRepositories } from '../interfaces/seed';
import { DEFAULT_SETTINGS, purchaseOrderSchema, vendorSchema } from '../schemas/procurement.schema';
import {
  historyEntrySchema,
  invoiceSchema,
  type Batch,
  type HistoryEntry,
  type Invoice,
} from '../schemas/workflow.schema';

export const SEED_HISTORY_BATCH_ID = 'seed-history';
const seedVendors = z.array(vendorSchema).parse(vendorsData);
const seedPurchaseOrders = z.array(purchaseOrderSchema).parse(purchaseOrdersData);
const seedHistory = z.array(historyEntrySchema).parse(historyData);

/**
 * Builds the approved history invoice record for one seeded entry.
 */
function buildHistoryInvoice(entry: HistoryEntry, sequence: number): Invoice {
  return invoiceSchema.parse({
    id: entry.id,
    batchId: SEED_HISTORY_BATCH_ID,
    fileName: 'history-record',
    fileSizeBytes: 0,
    sequence,
    submitterName: 'Demo history',
    submitterEmail: 'ap@demo.example',
    createdAt: entry.approvedAt,
    status: 'DECIDED',
    decision: 'APPROVE',
    reason: 'Approved before this system was introduced.',
    nextAction: 'No action needed.',
    fields: entry.fields,
    evidence: null,
    extractionSource: null,
    hasTextLayer: null,
    stages: [],
    checks: [],
    reviews: [],
    audit: [
      {
        at: entry.approvedAt,
        actor: 'Seed',
        action: 'APPROVED_HISTORY',
        detail: entry.detail,
      },
    ],
  });
}

/**
 * Builds the batch record that groups the seeded history invoices.
 */
function buildHistoryBatch(invoices: Invoice[]): Batch {
  return {
    id: SEED_HISTORY_BATCH_ID,
    submitterName: 'Demo history',
    submitterEmail: 'ap@demo.example',
    createdAt: invoices[0]?.createdAt ?? '2026-12-05T09:00:00.000Z',
    totalBytes: 0,
    invoiceIds: invoices.map((invoice) => invoice.id),
  };
}

/**
 * Clears invoices, batches and PDFs, then loads vendors, POs, settings and approved history.
 */
export async function seedDemoData(repos: SeedRepositories): Promise<void> {
  await repos.invoices.deleteAll();
  await repos.batches.deleteAll();
  await repos.pdfs.deleteAll();

  await repos.vendors.replaceAll(seedVendors);
  await repos.purchaseOrders.replaceAll(seedPurchaseOrders);
  await repos.settings.update({ ...DEFAULT_SETTINGS });

  const historyInvoices = seedHistory.map(buildHistoryInvoice);
  for (const invoice of historyInvoices) {
    await repos.invoices.create(invoice);
  }
  await repos.batches.create(buildHistoryBatch(historyInvoices));
}

/**
 * Loads the demo seed when Redis has no vendors and no invoices.
 */
export async function seedIfEmpty(repos: SeedRepositories): Promise<boolean> {
  const [vendors, invoices] = await Promise.all([repos.vendors.list(), repos.invoices.list()]);
  if (vendors.length > 0 || invoices.length > 0) {
    return false;
  }
  await seedDemoData(repos);
  return true;
}
