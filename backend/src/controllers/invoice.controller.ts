import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { listInvoicesQuerySchema } from '../schemas/request.schema';
import type { Invoice } from '../schemas/workflow.schema';
import { SEED_HISTORY_BATCH_ID } from '../repositories/seed';
import { findApprovedVendor } from '../rules/helpers';
import { appendAudit } from '../services/invoice-log';
import { HttpError } from '../utils/http-error';
import { normalizeText } from '../utils/normalize';
import { parseInput, routeParam } from '../utils/validate';

/**
 * Loads an invoice by route id or throws a 404 error.
 */
async function requireInvoice(context: AppContext, invoiceId: string): Promise<Invoice> {
  const invoice = await context.repos.invoices.getById(invoiceId);
  if (invoice === null) {
    throw new HttpError(404, 'Invoice not found.');
  }
  return invoice;
}

/**
 * Checks whether an invoice matches the text search across key fields.
 */
function matchesSearch(invoice: Invoice, search: string): boolean {
  const needle = normalizeText(search);
  const haystack = [
    invoice.fileName,
    invoice.submitterName,
    invoice.fields?.invoiceNumber ?? '',
    invoice.fields?.vendorName ?? '',
    invoice.fields?.poNumber ?? '',
    invoice.fields?.gstin ?? '',
  ]
    .map((value) => normalizeText(value))
    .join(' ');
  return haystack.includes(needle);
}

/**
 * Lists invoices with search, decision and status filters plus pagination.
 */
export async function listInvoicesController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(listInvoicesQuerySchema, req.query as unknown);
  const all = await context.repos.invoices.list();
  const chosenIds = (query.batchIds ?? '').split(',').filter((id) => id.length > 0);
  const filtered = all.filter((invoice) => {
    if (
      query.search !== undefined &&
      query.search !== '' &&
      !matchesSearch(invoice, query.search)
    ) {
      return false;
    }
    if (query.status !== undefined && invoice.status !== query.status) {
      return false;
    }
    if (chosenIds.length > 0 && !chosenIds.includes(invoice.batchId)) {
      return false;
    }
    if (query.batchId !== undefined && invoice.batchId !== query.batchId) {
      return false;
    }
    if (query.uploaded === 'true' && invoice.batchId === SEED_HISTORY_BATCH_ID) {
      return false;
    }
    if (query.decision !== undefined) {
      if (query.decision === 'PENDING') {
        if (invoice.decision !== null) {
          return false;
        }
      } else if (invoice.decision !== query.decision) {
        return false;
      }
    }
    return true;
  });
  filtered.sort((a, b) => {
    const byDate = b.createdAt.localeCompare(a.createdAt);
    return byDate !== 0 ? byDate : a.sequence - b.sequence;
  });
  const total = filtered.length;
  const start = (query.page - 1) * query.pageSize;
  const items = filtered.slice(start, start + query.pageSize);
  res.json({ items, total, page: query.page, pageSize: query.pageSize });
}

/**
 * Returns one invoice with its checks, evidence, stages and audit history.
 */
export async function getInvoiceController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const invoice = await requireInvoice(context, routeParam(req, 'id'));
  const vendors = await context.repos.vendors.list();
  const vendor = invoice.fields ? findApprovedVendor(invoice.fields, vendors) : null;
  res.json({
    ...invoice,
    vendorContact: vendor ? { name: vendor.name, email: vendor.email, phone: vendor.phone } : null,
  });
}

/**
 * Downloads the original PDF stored for an invoice.
 */
export async function downloadPdfController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const invoice = await requireInvoice(context, routeParam(req, 'id'));
  const pdf = await context.repos.pdfs.get(invoice.id);
  if (pdf === null) {
    throw new HttpError(404, 'Original PDF not found.');
  }
  const safeName = invoice.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  const mode = req.query.download === '1' ? 'attachment' : 'inline';
  res.setHeader('Content-Disposition', `${mode}; filename="${safeName}"`);
  res.send(pdf);
}

/**
 * Resets one invoice and queues a fresh extraction run.
 */
export async function rerunInvoiceController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const invoice = await requireInvoice(context, routeParam(req, 'id'));
  if (invoice.status !== 'DECIDED' || invoice.batchId === SEED_HISTORY_BATCH_ID) {
    throw new HttpError(409, 'Only a decided invoice can be re-run.');
  }
  const at = new Date().toISOString();
  let reset: Invoice = {
    ...invoice,
    status: 'QUEUED',
    decision: null,
    reason: null,
    nextAction: null,
    fields: null,
    evidence: null,
    extractionSource: null,
    hasTextLayer: null,
    checks: [],
    stages: [],
  };
  reset = appendAudit(reset, 'System', 'RERUN_REQUESTED', 'Re-run requested through the API.', at);
  await context.repos.invoices.update(reset);
  const jobId = await context.queues.enqueueExtract([invoice.id], invoice.batchId);
  res.status(202).json({ accepted: true, invoiceId: invoice.id, jobId });
}
