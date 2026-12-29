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
import type { ExtractionResult } from '../schemas/invoice.schema';
import type { Invoice } from '../schemas/workflow.schema';
import { isDailyLimitError } from '../services/groq-extractor';
import { appendAudit, appendStage, shortError } from '../services/invoice-log';
import { PdfReadError } from '../services/pdf';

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
 * Checks whether retrying the same extraction can never succeed.
 */
function isPermanentError(error: Error): boolean {
  return error instanceof PdfReadError || isDailyLimitError(error);
}

/**
 * Checks whether a failed job is out of retries or failed permanently.
 */
function isFinalFailure(job: Job<ExtractJobData>, error: Error): boolean {
  const attempts = job.opts.attempts ?? 1;
  return (
    job.attemptsMade >= attempts ||
    error instanceof UnrecoverableError ||
    error.name === 'UnrecoverableError'
  );
}

/**
 * Runs the extractor on several PDFs at once, or one by one when it cannot batch.
 */
async function runExtractor(
  extractor: InvoiceExtractor,
  pdfs: Buffer[],
): Promise<Array<ExtractionResult | Error>> {
  if (extractor.extractMany) {
    return extractor.extractMany(pdfs);
  }
  const outcomes: Array<ExtractionResult | Error> = [];
  for (const pdf of pdfs) {
    try {
      outcomes.push(await extractor.extract(pdf));
    } catch (error) {
      outcomes.push(error instanceof Error ? error : new Error('Unknown extraction error'));
    }
  }
  return outcomes;
}

/**
 * Stores a successful extraction on the invoice with its stage and audit events.
 */
async function saveExtracted(
  options: ExtractWorkerOptions,
  started: Invoice,
  result: ExtractionResult,
): Promise<void> {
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
}

/**
 * Marks the invoices of a job as reading and loads their PDFs.
 */
async function startInvoices(
  options: ExtractWorkerOptions,
  invoices: Invoice[],
): Promise<Array<{ invoice: Invoice; pdf: Buffer | null }>> {
  const startedAt = new Date().toISOString();
  const started: Array<{ invoice: Invoice; pdf: Buffer | null }> = [];
  for (const invoice of invoices) {
    const pdf = await options.context.repos.pdfs.get(invoice.id);
    const running: Invoice = {
      ...appendStage(invoice, 'READ', 'RUNNING', 'Reading the PDF file.', startedAt),
      status: 'EXTRACTING',
    };
    await options.context.repos.invoices.update(running);
    started.push({ invoice: running, pdf });
  }
  return started;
}

/**
 * Processes one extraction job for a group of invoices and records stages on each.
 */
async function processExtract(
  options: ExtractWorkerOptions,
  job: Job<ExtractJobData>,
): Promise<{ extracted: number; failed: number }> {
  const data = extractJobDataSchema.parse(job.data);
  const loaded = await Promise.all(
    data.invoiceIds.map((id) => options.context.repos.invoices.getById(id)),
  );
  const todo = loaded.filter(
    (invoice): invoice is Invoice =>
      invoice !== null && !isAlreadyExtracted(invoice, job.attemptsMade),
  );
  if (todo.length === 0) {
    return { extracted: 0, failed: 0 };
  }

  const started = await startInvoices(options, todo);
  const readable = started.filter(
    (item): item is { invoice: Invoice; pdf: Buffer } => item.pdf !== null,
  );
  const outcomes = await runExtractor(
    options.extractor,
    readable.map((item) => item.pdf),
  );

  const errors: Error[] = started
    .filter((item) => item.pdf === null)
    .map(() => new Error('Original PDF is missing.'));
  let extracted = 0;
  for (const [index, item] of readable.entries()) {
    const outcome = outcomes[index] ?? new Error('Extraction did not run.');
    if (outcome instanceof Error) {
      errors.push(outcome);
    } else {
      await saveExtracted(options, item.invoice, outcome);
      extracted += 1;
    }
  }
  if (extracted > 0) {
    await options.context.queues.enqueueDecideBatch(data.batchId);
  }
  const first = errors[0];
  if (first !== undefined) {
    if (errors.every(isPermanentError)) {
      throw new UnrecoverableError(first.message);
    }
    throw first;
  }
  return { extracted, failed: 0 };
}

/**
 * Marks one invoice as a manual-review hold after final extraction failure.
 */
async function holdFailedInvoice(
  options: ExtractWorkerOptions,
  invoiceId: string,
  error: Error,
  attempts: number,
): Promise<boolean> {
  const invoice = await options.context.repos.invoices.getById(invoiceId);
  if (invoice === null || (invoice.status !== 'QUEUED' && invoice.status !== 'EXTRACTING')) {
    return false;
  }
  const at = new Date().toISOString();
  const message = shortError(error);
  const tries = `${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`;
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
    `Extraction failed after ${tries}: ${message}`,
    at,
  );
  updated = appendStage(updated, 'DECIDE', 'PASSED', 'Decision: HOLD for manual review.', at);
  updated = {
    ...updated,
    status: 'DECIDED',
    decision: 'HOLD',
    reason: `Automatic extraction failed after ${tries}, so this invoice needs manual review. ${message}`,
    nextAction:
      'Open the original PDF and review it manually, or ask the vendor for a clearer copy.',
    checks: [],
  };
  updated = appendAudit(updated, 'System', 'EXTRACTION_FAILED', message, at);
  await options.context.repos.invoices.update(updated);
  return true;
}

/**
 * Holds every unfinished invoice of a failed job and resumes its batch.
 */
async function finalizeExtractionFailure(
  options: ExtractWorkerOptions,
  data: ExtractJobData,
  error: Error,
  attempts: number,
): Promise<void> {
  let held = false;
  for (const invoiceId of data.invoiceIds) {
    held = (await holdFailedInvoice(options, invoiceId, error, attempts)) || held;
  }
  if (held) {
    await options.context.queues.enqueueDecideBatch(data.batchId);
  }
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
    if (!job || !isFinalFailure(job, error)) {
      return;
    }
    const data = extractJobDataSchema.safeParse(job.data);
    if (!data.success) {
      console.error('Extract job failed with invalid data:', error.message);
      return;
    }
    finalizeExtractionFailure(options, data.data, error, job.attemptsMade).catch(
      (cause: unknown) => {
        console.error('Could not record extraction failure:', shortError(cause));
      },
    );
  });
  worker.on('error', (error) => {
    console.error('Extract worker error:', error.message);
  });
  return worker;
}
