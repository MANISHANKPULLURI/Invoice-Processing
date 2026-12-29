import { UnrecoverableError, Worker, type Job } from 'bullmq';
import {
  EXTRACT_BACKOFF_MS,
  EXTRACT_CONCURRENCY,
  EXTRACT_QUEUE_NAME,
  EXTRACT_RATE_LIMIT_BACKOFF_MS,
  bullPrefix,
} from '../config/queue';
import { createRedisConnection } from '../config/redis';
import type { AppContext } from '../interfaces/app-context';
import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import { createExtractBackoff } from '../queues/backoff';
import { extractJobDataSchema, type ExtractJobData } from '../schemas/job.schema';
import type { Invoice } from '../schemas/workflow.schema';
import { appendAudit, appendStage, shortError } from '../services/invoice-log';

export interface ExtractWorkerOptions {
  context: AppContext;
  extractor: InvoiceExtractor;
  redisUrl: string;
  prefix: string;
  rateMax: number;
  rateDurationMs: number;
  concurrency?: number;
  backoffBaseMs?: number;
  rateLimitBackoffMs?: number;
}

/**
 * Checks whether an invoice already has a finished or in-flight extraction.
 */
function isAlreadyExtracted(invoice: Invoice, attemptsMade: number): boolean {
  if (
    invoice.status === 'EXTRACTED' ||
    invoice.status === 'DECIDING' ||
    invoice.status === 'DECIDED'
  ) {
    return true;
  }
  return invoice.status === 'EXTRACTING' && attemptsMade === 0;
}

/**
 * Processes one extraction job and records stages on the invoice.
 */
async function processExtract(
  options: ExtractWorkerOptions,
  job: Job<ExtractJobData>,
): Promise<{ invoiceId: string; outcome: 'EXTRACTED' | 'SKIPPED' }> {
  const data = extractJobDataSchema.parse(job.data);
  const invoice = await options.context.repos.invoices.getById(data.invoiceId);
  if (invoice === null) {
    throw new UnrecoverableError('Invoice not found.');
  }
  if (isAlreadyExtracted(invoice, job.attemptsMade)) {
    return { invoiceId: invoice.id, outcome: 'SKIPPED' };
  }
  const pdf = await options.context.repos.pdfs.get(invoice.id);
  if (pdf === null) {
    throw new Error('Original PDF is missing.');
  }
  const startedAt = new Date().toISOString();
  let started = appendStage(invoice, 'READ', 'RUNNING', 'Reading the PDF file.', startedAt);
  started = { ...started, status: 'EXTRACTING' };
  await options.context.repos.invoices.update(started);

  const result = await options.extractor.extract(pdf);
  const at = new Date().toISOString();
  let updated = appendStage(started, 'READ', 'PASSED', 'PDF read.', at);
  updated = appendStage(
    updated,
    'EXTRACT',
    'PASSED',
    result.source === 'SAVED'
      ? 'Fields loaded from the saved extraction.'
      : 'Fields extracted with AI.',
    at,
  );
  updated = appendStage(
    updated,
    'VALIDATE',
    'PASSED',
    'Extracted values cleaned and validated.',
    at,
  );
  updated = {
    ...updated,
    status: 'EXTRACTED',
    fields: result.fields,
    evidence: result.evidence,
    extractionSource: result.source,
    hasTextLayer: result.hasTextLayer,
  };
  updated = appendAudit(
    updated,
    'System',
    'EXTRACTED',
    result.source === 'SAVED'
      ? 'Used the saved extraction for this bundled sample.'
      : 'Extracted fields with AI.',
    at,
  );
  await options.context.repos.invoices.update(updated);
  await options.context.queues.enqueueDecideBatch(data.batchId);
  return { invoiceId: invoice.id, outcome: 'EXTRACTED' };
}

/**
 * Marks an invoice as a manual-review hold after final extraction failure and resumes its batch.
 */
async function finalizeExtractionFailure(
  options: ExtractWorkerOptions,
  data: ExtractJobData,
  error: Error,
  attempts: number,
): Promise<void> {
  const invoice = await options.context.repos.invoices.getById(data.invoiceId);
  if (invoice === null || (invoice.status !== 'QUEUED' && invoice.status !== 'EXTRACTING')) {
    return;
  }
  const at = new Date().toISOString();
  const message = shortError(error);
  let updated = appendStage(
    invoice,
    'READ',
    'FAILED',
    'The PDF could not be read or extracted.',
    at,
  );
  updated = appendStage(
    updated,
    'EXTRACT',
    'FAILED',
    `Extraction failed after ${attempts} attempts: ${message}`,
    at,
  );
  updated = appendStage(updated, 'DECIDE', 'PASSED', 'Decision: HOLD for manual review.', at);
  updated = {
    ...updated,
    status: 'DECIDED',
    decision: 'HOLD',
    reason: `Automatic extraction failed after ${attempts} attempts, so this invoice needs manual review. ${message}`,
    nextAction:
      'Open the original PDF and review it manually, or ask the vendor for a clearer copy.',
    checks: [],
  };
  updated = appendAudit(updated, 'System', 'EXTRACTION_FAILED', message, at);
  await options.context.repos.invoices.update(updated);
  await options.context.queues.enqueueDecideBatch(data.batchId);
}

/**
 * Creates the extraction worker with its rate limiter and final-failure handler.
 */
export function createExtractWorker(options: ExtractWorkerOptions): Worker<ExtractJobData> {
  const worker = new Worker<ExtractJobData>(
    EXTRACT_QUEUE_NAME,
    async (job) => processExtract(options, job),
    {
      connection: createRedisConnection(options.redisUrl),
      prefix: bullPrefix(options.prefix),
      concurrency: options.concurrency ?? EXTRACT_CONCURRENCY,
      limiter: { max: options.rateMax, duration: options.rateDurationMs },
      settings: {
        backoffStrategy: createExtractBackoff(
          options.backoffBaseMs ?? EXTRACT_BACKOFF_MS,
          options.rateLimitBackoffMs ?? EXTRACT_RATE_LIMIT_BACKOFF_MS,
        ),
      },
    },
  );
  worker.on('failed', (job, error) => {
    if (!job) {
      return;
    }
    const attempts = job.opts.attempts ?? 1;
    if (job.attemptsMade >= attempts) {
      const data = extractJobDataSchema.safeParse(job.data);
      if (!data.success) {
        console.error('Extract job failed with invalid data:', error.message);
        return;
      }
      finalizeExtractionFailure(options, data.data, error, attempts).catch((cause: unknown) => {
        console.error('Could not record extraction failure:', shortError(cause));
      });
    }
  });
  worker.on('error', (error) => {
    console.error('Extract worker error:', error.message);
  });
  return worker;
}
