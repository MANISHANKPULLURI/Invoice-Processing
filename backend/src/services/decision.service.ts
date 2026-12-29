import type { AppContext } from '../interfaces/app-context';
import { runDecision } from '../rules/index';
import type { Invoice } from '../schemas/workflow.schema';
import { readPdf } from './pdf';
import { appendAudit, appendStage } from './invoice-log';

/**
 * Reads the PDF text layer when the invoice is known to have one.
 */
async function loadTextLayer(context: AppContext, invoice: Invoice): Promise<string | null> {
  if (invoice.hasTextLayer !== true) {
    return null;
  }
  const pdf = await context.repos.pdfs.get(invoice.id);
  if (pdf === null) {
    throw new Error(`Original PDF is missing for invoice ${invoice.id}.`);
  }
  const reading = await readPdf(pdf);
  return reading.hasTextLayer ? reading.text : null;
}

/**
 * Runs the rules engine for one extracted invoice and stores the decision.
 */
export async function decideInvoice(context: AppContext, invoice: Invoice): Promise<Invoice> {
  if (invoice.fields === null) {
    throw new Error(`Invoice ${invoice.id} has no extracted fields to decide.`);
  }
  const matchingAt = new Date().toISOString();
  const deciding: Invoice = {
    ...appendStage(
      invoice,
      'MATCH',
      'RUNNING',
      'Matching against vendors, purchase orders and history.',
      matchingAt,
    ),
    status: 'DECIDING',
  };
  await context.repos.invoices.update(deciding);

  const [textLayer, vendors, purchaseOrders, invoices, settings] = await Promise.all([
    loadTextLayer(context, deciding),
    context.repos.vendors.list(),
    context.repos.purchaseOrders.list(),
    context.repos.invoices.list(),
    context.repos.settings.get(),
  ]);
  const fields = deciding.fields;
  if (fields === null) {
    throw new Error(`Invoice ${deciding.id} has no extracted fields to decide.`);
  }
  const result = runDecision({
    invoiceId: deciding.id,
    fields,
    hasTextLayer: deciding.hasTextLayer === true,
    textLayer,
    vendors,
    purchaseOrders,
    invoices,
    settings,
  });

  const at = new Date().toISOString();
  let updated = appendStage(
    deciding,
    'MATCH',
    'PASSED',
    'Matched against vendors, purchase orders and history.',
    at,
  );
  updated = appendStage(updated, 'DECIDE', 'PASSED', `Decision: ${result.decision}.`, at);
  updated = {
    ...updated,
    status: 'DECIDED',
    decision: result.decision,
    reason: result.reason,
    nextAction: result.nextAction,
    checks: result.checks,
  };
  updated = appendAudit(updated, 'System', 'DECIDED', `${result.decision}: ${result.reason}`, at);
  await context.repos.invoices.update(updated);
  return updated;
}

/**
 * Decides ready invoices in upload order and stops at the first invoice not ready.
 */
export async function processDecideBatch(context: AppContext, batchId: string): Promise<number> {
  const batch = await context.repos.batches.getById(batchId);
  if (batch === null) {
    return 0;
  }
  let decided = 0;
  for (const invoiceId of batch.invoiceIds) {
    const invoice = await context.repos.invoices.getById(invoiceId);
    if (invoice === null) {
      continue;
    }
    if (invoice.status === 'DECIDED') {
      continue;
    }
    const ready =
      invoice.status === 'EXTRACTED' || (invoice.status === 'DECIDING' && invoice.fields !== null);
    if (!ready) {
      return decided;
    }
    await decideInvoice(context, invoice);
    decided += 1;
  }
  return decided;
}
