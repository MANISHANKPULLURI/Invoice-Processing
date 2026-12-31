import { MoneyTally, type MoneyTotal } from '../utils/money-totals';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env';
import type { AppContext } from '../interfaces/app-context';
import type { UploadFields } from '../schemas/request.schema';
import { invoiceSchema, type Batch, type Invoice } from '../schemas/workflow.schema';
import { chunk } from '../utils/chunk';
import { HttpError } from '../utils/http-error';
import { appendAudit } from './invoice-log';
import { SEED_HISTORY_BATCH_ID, seedDemoData } from '../repositories/seed';

export const MAX_UPLOAD_FILES = 50;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_BATCH_BYTES = 50 * 1024 * 1024;

export interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface BatchProgress {
  total: number;
  decided: number;
  processing: number;
  queued: number;
  percentComplete: number;
}

export interface BatchDetail extends Batch {
  invoices: Invoice[];
  progress: BatchProgress;
}

/**
 * Checks uploaded files for count, type, magic bytes, per file size and batch size.
 */
export function validateUploadedFiles(files: UploadedFile[]): void {
  if (files.length < 1 || files.length > MAX_UPLOAD_FILES) {
    throw new HttpError(400, `Upload between 1 and ${MAX_UPLOAD_FILES} PDF files.`);
  }
  const totalBytes = files.reduce((sum, file) => sum + file.buffer.length, 0);
  if (totalBytes > MAX_BATCH_BYTES) {
    throw new HttpError(413, 'The batch is larger than 50 MB. Split it into smaller batches.');
  }
  for (const file of files) {
    if (file.buffer.length === 0) {
      throw new HttpError(400, `${file.originalname} is empty.`);
    }
    if (file.buffer.length > MAX_PDF_BYTES) {
      throw new HttpError(413, `${file.originalname} is larger than 10 MB.`);
    }
    const magic = file.buffer.subarray(0, 5).toString('latin1');
    if (file.mimetype !== 'application/pdf' || magic !== '%PDF-') {
      throw new HttpError(400, `${file.originalname} is not a PDF file.`);
    }
  }
}

/**
 * Removes partially saved batch records after a storage failure.
 */
async function cleanupFailedUpload(
  context: AppContext,
  batchId: string,
  invoiceIds: string[],
): Promise<void> {
  await Promise.allSettled([
    ...invoiceIds.map((invoiceId) => context.repos.pdfs.delete(invoiceId)),
    ...invoiceIds.map((invoiceId) => context.repos.invoices.delete(invoiceId)),
    context.repos.batches.delete(batchId),
  ]);
}

/**
 * Stores an uploaded batch, its PDFs and invoices, then queues extraction for each file.
 */
export async function createUploadedBatch(
  context: AppContext,
  fields: UploadFields,
  files: UploadedFile[],
): Promise<BatchDetail> {
  validateUploadedFiles(files);
  const batchId = randomUUID();
  const createdAt = new Date().toISOString();
  const totalBytes = files.reduce((sum, file) => sum + file.buffer.length, 0);
  const invoiceIds: string[] = [];
  const invoices: Invoice[] = [];

  for (const [index, file] of files.entries()) {
    const invoiceId = randomUUID();
    invoiceIds.push(invoiceId);
    let invoice = invoiceSchema.parse({
      id: invoiceId,
      batchId,
      fileName: file.originalname,
      fileSizeBytes: file.buffer.length,
      sequence: index,
      submitterName: fields.submitterName,
      submitterEmail: fields.submitterEmail,
      createdAt,
      status: 'QUEUED',
      decision: null,
      reason: null,
      nextAction: null,
      fields: null,
      evidence: null,
      extractionSource: null,
      hasTextLayer: null,
      stages: [],
      checks: [],
      reviews: [],
      audit: [],
    });
    invoice = appendAudit(
      invoice,
      fields.submitterName,
      'UPLOADED',
      `Uploaded ${file.originalname}.`,
      createdAt,
    );
    invoices.push(invoice);
  }

  const batch: Batch = {
    id: batchId,
    name: fields.runName ? fields.runName : null,
    submitterName: fields.submitterName,
    submitterEmail: fields.submitterEmail,
    createdAt,
    totalBytes,
    invoiceIds,
  };

  try {
    for (const [index, file] of files.entries()) {
      const invoiceId = invoiceIds[index];
      const invoice = invoices[index];
      if (!invoiceId || !invoice) {
        throw new Error('Uploaded file list and invoice list do not match.');
      }
      await context.repos.pdfs.save(invoiceId, file.buffer);
      await context.repos.invoices.create(invoice);
    }
    await context.repos.batches.create(batch);
  } catch (error) {
    await cleanupFailedUpload(context, batchId, invoiceIds);
    throw error;
  }

  for (const group of chunk(invoiceIds, env.EXTRACT_BATCH_SIZE)) {
    await context.queues.enqueueExtract(group, batchId);
  }

  return {
    ...batch,
    invoices,
    progress: buildProgress(invoices, invoiceIds.length),
  };
}

/**
 * Computes batch progress counts from its invoices.
 */
function buildProgress(invoices: Invoice[], total: number): BatchProgress {
  const decided = invoices.filter((invoice) => invoice.status === 'DECIDED').length;
  const queued = invoices.filter((invoice) => invoice.status === 'QUEUED').length;
  const processing = invoices.filter(
    (invoice) =>
      invoice.status === 'EXTRACTING' ||
      invoice.status === 'EXTRACTED' ||
      invoice.status === 'DECIDING',
  ).length;
  return {
    total,
    decided,
    processing,
    queued,
    percentComplete: total === 0 ? 0 : Math.round((decided / total) * 100),
  };
}

export interface BatchSummary {
  id: string;
  submitterName: string;
  submitterEmail: string;
  name: string | null;
  createdAt: string;
  totalInvoices: number;
  decided: number;
  pending: number;
  approved: number;
  held: number;
  rejected: number;
  correctionRequested: number;
  amountsOnHold: MoneyTotal[];
  complete: boolean;
}

/**
 * Builds the history summary of one batch from its invoices.
 */
function summarizeBatch(batch: Batch, invoices: Invoice[]): BatchSummary {
  const count = (decision: Invoice['decision']): number =>
    invoices.filter((invoice) => invoice.decision === decision).length;
  const decided = invoices.filter((invoice) => invoice.status === 'DECIDED').length;
  const onHold = new MoneyTally();
  for (const invoice of invoices.filter((item) => item.decision === 'HOLD')) {
    onHold.add(invoice.fields?.currency ?? null, invoice.fields?.total ?? 0);
  }
  return {
    id: batch.id,
    submitterName: batch.submitterName,
    submitterEmail: batch.submitterEmail,
    name: batch.name ?? null,
    createdAt: batch.createdAt,
    totalInvoices: batch.invoiceIds.length,
    decided,
    pending: batch.invoiceIds.length - decided,
    approved: count('APPROVE'),
    held: count('HOLD'),
    rejected: count('REJECT'),
    correctionRequested: count('CORRECTION_REQUESTED'),
    amountsOnHold: onHold.totals(),
    complete: decided === batch.invoiceIds.length,
  };
}

/**
 * Lists uploaded batches newest first with decision counts, leaving out the seeded history.
 */
export async function listBatchSummaries(context: AppContext): Promise<BatchSummary[]> {
  const [batches, invoices] = await Promise.all([
    context.repos.batches.list(),
    context.repos.invoices.list(),
  ]);
  const byBatch = new Map<string, Invoice[]>();
  for (const invoice of invoices) {
    byBatch.set(invoice.batchId, [...(byBatch.get(invoice.batchId) ?? []), invoice]);
  }
  return batches
    .filter((batch) => batch.id !== SEED_HISTORY_BATCH_ID)
    .map((batch) => summarizeBatch(batch, byBatch.get(batch.id) ?? []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Loads a batch with its invoices in upload order and progress counts.
 */
export async function getBatchDetail(context: AppContext, batchId: string): Promise<BatchDetail> {
  const batch = await context.repos.batches.getById(batchId);
  if (batch === null) {
    throw new HttpError(404, 'Batch not found.');
  }
  const allInvoices = await context.repos.invoices.list();
  const byId = new Map(allInvoices.map((invoice) => [invoice.id, invoice]));
  const invoices = batch.invoiceIds
    .map((id) => byId.get(id))
    .filter((invoice): invoice is Invoice => invoice !== undefined);
  return {
    ...batch,
    invoices,
    progress: buildProgress(invoices, batch.invoiceIds.length),
  };
}

/**
 * Re-queues invoices left unfinished after a restart.
 */
export async function requeueUnfinished(context: AppContext): Promise<{
  extractions: number;
  batches: number;
}> {
  const invoices = await context.repos.invoices.list();
  const decideBatches = new Set<string>();
  const toExtract = new Map<string, string[]>();
  const at = new Date().toISOString();

  for (const invoice of invoices) {
    if (invoice.status === 'DECIDED') {
      continue;
    }
    const needsExtraction =
      invoice.status === 'QUEUED' ||
      invoice.status === 'EXTRACTING' ||
      (invoice.status === 'DECIDING' && invoice.fields === null);
    if (needsExtraction) {
      if (invoice.status !== 'QUEUED') {
        await context.repos.invoices.update(
          appendAudit(
            { ...invoice, status: 'QUEUED' },
            'System',
            'REQUEUED',
            'Re-queued after an interrupted extraction.',
            at,
          ),
        );
      }
      toExtract.set(invoice.batchId, [...(toExtract.get(invoice.batchId) ?? []), invoice.id]);
      continue;
    }
    if (invoice.status === 'DECIDING') {
      await context.repos.invoices.update(
        appendAudit(
          { ...invoice, status: 'EXTRACTED' },
          'System',
          'REQUEUED',
          'Resumed decision after an interruption.',
          at,
        ),
      );
    }
    decideBatches.add(invoice.batchId);
  }

  let extractions = 0;
  for (const [batchId, ids] of toExtract) {
    for (const group of chunk(ids, env.EXTRACT_BATCH_SIZE)) {
      await context.queues.enqueueExtract(group, batchId);
    }
    extractions += ids.length;
  }
  for (const batchId of decideBatches) {
    await context.queues.enqueueDecideBatch(batchId);
  }
  return { extractions, batches: decideBatches.size };
}

/**
 * Clears every stored invoice, batch, PDF and queued job, then restores the demo seed.
 */
export async function resetDemoData(context: AppContext): Promise<void> {
  await context.queues.clear();
  await seedDemoData(context.repos);
}
