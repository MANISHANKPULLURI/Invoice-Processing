import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from '../src/app';
import type { AppContext } from '../src/interfaces/app-context';
import type { InvoiceExtractor } from '../src/interfaces/invoice-extractor';
import { RedisJobQueues } from '../src/queues/queues';
import { seedDemoData } from '../src/repositories/seed';
import { DEFAULT_SETTINGS } from '../src/schemas/procurement.schema';
import {
  extractionResultSchema,
  type ExtractionResult,
  type InvoiceFields,
} from '../src/schemas/invoice.schema';
import { batchSchema, invoiceSchema, type Invoice } from '../src/schemas/workflow.schema';
import { readPdf } from '../src/services/pdf';
import { requeueUnfinished } from '../src/services/batch.service';
import { processDecideBatch } from '../src/services/decision.service';
import { AiRequestError } from '../src/services/groq-extractor';
import {
  SavedExtractionFallbackExtractor,
  loadSavedExtractions,
} from '../src/services/saved-extractions';
import { startWorkers, type RunningWorkers } from '../src/workers/index';
import { cleanupTestContext, createTestContext, makeInvoice, type TestContext } from './helpers';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
const samplesDir = join(import.meta.dir, '..', 'samples');

const batchDetailSchema = batchSchema.extend({
  invoices: z.array(invoiceSchema),
  progress: z.object({
    total: z.number().int(),
    decided: z.number().int(),
    processing: z.number().int(),
    queued: z.number().int(),
    percentComplete: z.number(),
  }),
});

interface FileUpload {
  fileName: string;
  buffer: Buffer;
}

interface TestHarness {
  context: TestContext;
  app: Express;
  queues: RedisJobQueues;
  workers: RunningWorkers;
  extractor: MarkerExtractor;
}

class MarkerExtractor implements InvoiceExtractor {
  private readonly saved: SavedExtractionFallbackExtractor;
  private readonly fieldsByMarker = new Map<string, InvoiceFields>();
  private readonly errorsByMarker = new Map<string, Error>();
  readonly groupSizes: number[] = [];

  constructor(saved: SavedExtractionFallbackExtractor) {
    this.saved = saved;
  }

  /**
   * Registers fields for a fake PDF marker and returns the PDF buffer.
   */
  register(marker: string, fields: InvoiceFields): Buffer {
    this.fieldsByMarker.set(marker, fields);
    return Buffer.from(
      `%PDF-1.4\n% ${marker}\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n`,
      'latin1',
    );
  }

  /**
   * Registers an error thrown for any PDF carrying the marker and returns the PDF buffer.
   */
  registerFailure(marker: string, error: Error): Buffer {
    this.errorsByMarker.set(marker, error);
    return Buffer.from(`%PDF-1.4\n% ${marker}\n%%EOF\n`, 'latin1');
  }

  /**
   * Reads a group of PDFs together and records the group size.
   */
  extractMany(pdfs: Buffer[]): Promise<Array<ExtractionResult | Error>> {
    this.groupSizes.push(pdfs.length);
    return Promise.all(
      pdfs.map((pdf) =>
        this.extract(pdf).catch((error: unknown) =>
          error instanceof Error ? error : new Error('Unknown error'),
        ),
      ),
    );
  }

  /**
   * Uses bundled saved extractions first, then registered marker fields, and fails otherwise.
   */
  async extract(pdf: Buffer): Promise<ExtractionResult> {
    try {
      return await this.saved.extract(pdf);
    } catch (error) {
      const text = pdf.toString('latin1');
      for (const [marker, failure] of this.errorsByMarker) {
        if (text.includes(marker)) {
          throw failure;
        }
      }
      for (const [marker, fields] of this.fieldsByMarker) {
        if (text.includes(marker)) {
          return extractionResultSchema.parse({
            fields,
            evidence: {},
            source: 'AI',
            hasTextLayer: false,
          });
        }
      }
      throw error;
    }
  }
}

/**
 * Builds valid Nimbus invoice fields for marker tests.
 */
function nimbusFields(overrides: Partial<InvoiceFields> = {}): InvoiceFields {
  return {
    documentType: 'TAX_INVOICE',
    vendorName: 'Nimbus Office Supplies',
    gstin: '36AABCN1234F1Z5',
    invoiceNumber: 'NOS-7001',
    invoiceDate: '2026-12-14',
    poNumber: 'PO-1001',
    lineItems: [{ description: 'Office chair', quantity: 5, unitRate: 500000, amount: 2500000 }],
    subtotal: 2500000,
    delivery: null,
    packing: null,
    otherCharges: null,
    discount: null,
    tax: 450000,
    total: 2950000,
    currency: 'INR',
    bankAccount: '100000000001',
    ifsc: 'TEST0000001',
    ...overrides,
  };
}

/**
 * Builds valid Kaveri invoice fields for marker tests.
 */
function kaveriFields(overrides: Partial<InvoiceFields> = {}): InvoiceFields {
  return {
    documentType: 'TAX_INVOICE',
    vendorName: 'Kaveri Packaging',
    gstin: '36AABCK2345G1Z6',
    invoiceNumber: 'KAV-7001',
    invoiceDate: '2026-12-14',
    poNumber: 'PO-1002',
    lineItems: [{ description: 'Corrugated box', quantity: 400, unitRate: 5000, amount: 2000000 }],
    subtotal: 2000000,
    delivery: null,
    packing: null,
    otherCharges: null,
    discount: null,
    tax: 360000,
    total: 2360000,
    currency: 'INR',
    bankAccount: '100000000002',
    ifsc: 'TEST0000002',
    ...overrides,
  };
}

/**
 * Builds an Orion invoice that duplicates the seeded approved invoice INV-0045.
 */
function duplicateOrionFields(): InvoiceFields {
  return {
    documentType: 'TAX_INVOICE',
    vendorName: 'Orion IT Services',
    gstin: '29AABCO3456H1Z7',
    invoiceNumber: 'INV/45',
    invoiceDate: '2026-12-05',
    poNumber: 'PO-1003',
    lineItems: [
      { description: 'Annual support plan', quantity: 1, unitRate: 3000000, amount: 3000000 },
    ],
    subtotal: 3000000,
    delivery: null,
    packing: null,
    otherCharges: null,
    discount: null,
    tax: 540000,
    total: 3540000,
    currency: 'INR',
    bankAccount: '100000000003',
    ifsc: 'TEST0000003',
  };
}

/**
 * Builds a Sahyadri invoice with no invoice number for hold and correction tests.
 */
function missingNumberFields(overrides: Partial<InvoiceFields> = {}): InvoiceFields {
  return {
    documentType: 'TAX_INVOICE',
    vendorName: 'Sahyadri Industrial Tools',
    gstin: '27AABCS5678K1Z9',
    invoiceNumber: null,
    invoiceDate: '2026-12-12',
    poNumber: 'PO-1005',
    lineItems: [{ description: 'Drill machine', quantity: 1, unitRate: 700000, amount: 700000 }],
    subtotal: 700000,
    delivery: null,
    packing: null,
    otherCharges: null,
    discount: null,
    tax: 126000,
    total: 826000,
    currency: 'INR',
    bankAccount: '100000000005',
    ifsc: 'TEST0000005',
    ...overrides,
  };
}

/**
 * Creates the app, queues, workers and test extractor for the suite.
 */
async function createHarness(): Promise<TestHarness> {
  const context = createTestContext();
  await seedDemoData(context.repos);
  const saved = await loadSavedExtractions(samplesDir);
  const failing: InvoiceExtractor = {
    extract(): Promise<ExtractionResult> {
      return Promise.reject(new AiRequestError('Test AI failure', null));
    },
  };
  const extractor = new MarkerExtractor(new SavedExtractionFallbackExtractor(failing, saved));
  const queues = new RedisJobQueues({
    url: redisUrl,
    prefix: context.prefix,
  });
  const appContext: AppContext = { repos: context.repos, queues };
  const workers = startWorkers({
    context: appContext,
    extractor,
    redisUrl,
    prefix: context.prefix,
    rateMax: 1000,
    rateDurationMs: 50,
    extractConcurrency: 2,
    backoffBaseMs: 15,
    rateLimitBackoffMs: 30,
    decideConcurrency: 1,
  });
  const app = createApp(appContext);
  return { context, app, queues, workers, extractor };
}

/**
 * Uploads PDF buffers with valid submitter fields and returns the created batch id.
 */
async function uploadBatch(app: Express, files: FileUpload[], runName?: string): Promise<string> {
  let pending = request(app)
    .post('/api/batches')
    .field('submitterName', 'Asha Rao')
    .field('submitterEmail', 'asha@company.example');
  if (runName !== undefined) {
    pending = pending.field('runName', runName);
  }
  for (const file of files) {
    pending = pending.attach('files', file.buffer, {
      filename: file.fileName,
      contentType: 'application/pdf',
    });
  }
  const response = await pending;
  expect(response.status).toBe(201);
  const body = z.object({ batchId: z.string().min(1) }).parse(response.body);
  return body.batchId;
}

/**
 * Polls a batch until the expected number of invoices is decided.
 */
async function waitForBatch(
  app: Express,
  batchId: string,
  expectedDecided: number,
  timeoutMs = 15000,
): Promise<z.infer<typeof batchDetailSchema>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const response = await request(app).get(`/api/batches/${batchId}`);
    if (response.status === 200) {
      const detail = batchDetailSchema.parse(response.body);
      if (detail.progress.decided === expectedDecided) {
        return detail;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`Timed out waiting for batch ${batchId} to decide ${expectedDecided} invoices.`);
}

/**
 * Polls one invoice until the predicate matches.
 */
async function waitForInvoice(
  app: Express,
  invoiceId: string,
  predicate: (invoice: Invoice) => boolean,
  timeoutMs = 15000,
): Promise<Invoice> {
  const deadline = Date.now() + timeoutMs;
  let last: Invoice | null = null;
  while (Date.now() < deadline) {
    const response = await request(app).get(`/api/invoices/${invoiceId}`);
    if (response.status === 200) {
      const invoice = invoiceSchema.parse(response.body);
      last = invoice;
      if (predicate(invoice)) {
        return invoice;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(
    `Timed out waiting for invoice ${invoiceId}. Last status ${last?.status ?? 'none'}, decision ${last?.decision ?? 'none'}.`,
  );
}

/**
 * Returns the invoice with the given file name from a batch detail.
 */
function invoiceByFile(detail: z.infer<typeof batchDetailSchema>, fileName: string): Invoice {
  const found = detail.invoices.find((invoice) => invoice.fileName === fileName);
  if (found === undefined) {
    throw new Error(`Invoice ${fileName} not found in batch.`);
  }
  return found;
}

/**
 * Lists the names of checks that failed on an invoice.
 */
function failedCodes(invoice: Invoice): string[] {
  return invoice.checks.filter((check) => check.status === 'FAIL').map((check) => check.code);
}

/**
 * Reads the error message from an API error response body.
 */
function errorMessage(response: { body: unknown }): string {
  return z.object({ error: z.string() }).parse(response.body).error;
}

const quickMix = [
  '01-nos-401.pdf',
  '02-scan.pdf',
  '09-nos-401.pdf',
  '10-kav-501.pdf',
  '15-kav-506.pdf',
  '19-kav-511.pdf',
  '25-inv-0045.pdf',
  '38-sit-801.pdf',
  '43-sit-806.pdf',
  '50-unk-900.pdf',
];

let harness: TestHarness;

beforeAll(async () => {
  harness = await createHarness();
});

beforeEach(async () => {
  await seedDemoData(harness.context.repos);
});

afterAll(async () => {
  await harness.workers.close();
  await harness.queues.clear();
  await harness.queues.close();
  await cleanupTestContext(harness.context);
});

describe('batch pipeline', () => {
  test('the five main samples give their expected decisions in one batch', async () => {
    const names = [
      '01-clean.pdf',
      '02-scan-no-number.pdf',
      '03-duplicate.pdf',
      '04-split-po.pdf',
      '05-bank-change.pdf',
    ];
    const files: FileUpload[] = [];
    for (const fileName of names) {
      files.push({ fileName, buffer: await readFile(join(samplesDir, fileName)) });
    }
    const batchId = await uploadBatch(harness.app, files);
    const detail = await waitForBatch(harness.app, batchId, 5);

    const clean = invoiceByFile(detail, '01-clean.pdf');
    expect(clean.decision).toBe('APPROVE');
    expect(clean.extractionSource).toBe('SAVED');
    expect(failedCodes(clean)).toEqual([]);

    const scan = invoiceByFile(detail, '02-scan-no-number.pdf');
    expect(scan.decision).toBe('HOLD');
    expect(scan.hasTextLayer).toBe(false);
    expect(failedCodes(scan)).toEqual(['MISSING_FIELD']);
    expect(scan.checks).toHaveLength(15);
    expect(scan.checks.find((check) => check.code === 'MISSING_FIELD')?.message).toContain(
      'invoice number',
    );
    expect(scan.checks.find((check) => check.code === 'TEXT_MISMATCH')?.status).toBe('SKIPPED');
    for (const stage of ['READ', 'EXTRACT', 'VALIDATE', 'MATCH', 'DECIDE'] as const) {
      expect(scan.stages.some((event) => event.stage === stage)).toBe(true);
    }

    const duplicate = invoiceByFile(detail, '03-duplicate.pdf');
    expect(duplicate.decision).toBe('REJECT');
    expect(failedCodes(duplicate)).toContain('DUPLICATE');
    expect(duplicate.checks.find((check) => check.code === 'DUPLICATE')?.severity).toBe('REJECT');

    const split = invoiceByFile(detail, '04-split-po.pdf');
    expect(split.decision).toBe('HOLD');
    expect(failedCodes(split)).toContain('OVER_PO_LIMIT');

    const bank = invoiceByFile(detail, '05-bank-change.pdf');
    expect(bank.decision).toBe('HOLD');
    expect(failedCodes(bank)).toEqual(['BANK_MISMATCH']);
    const bankFinding = bank.checks.find((check) => check.code === 'BANK_MISMATCH');
    expect(bankFinding?.severity).toBe('FRAUD');
    expect(bankFinding?.nextAction).toContain('number on file');
  });

  test('a broken file fails to a manual hold without stopping the rest of the batch', async () => {
    const cleanPdf = harness.extractor.register('CLEAN-BRK-01', nimbusFields());
    const broken = Buffer.from('%PDF-1.4\nthis is not a real pdf\n%%EOF\n', 'latin1');
    const batchId = await uploadBatch(harness.app, [
      { fileName: '00-broken.pdf', buffer: broken },
      { fileName: '01-good.pdf', buffer: cleanPdf },
    ]);
    const detail = await waitForBatch(harness.app, batchId, 2);

    const brokenInvoice = invoiceByFile(detail, '00-broken.pdf');
    expect(brokenInvoice.status).toBe('DECIDED');
    expect(brokenInvoice.decision).toBe('HOLD');
    expect(brokenInvoice.reason).toContain('extraction failed after 4 attempts');
    expect(brokenInvoice.stages.find((event) => event.stage === 'EXTRACT')?.status).toBe('FAILED');
    expect(brokenInvoice.checks).toEqual([]);

    const goodInvoice = invoiceByFile(detail, '01-good.pdf');
    expect(goodInvoice.decision).toBe('APPROVE');
    expect(failedCodes(goodInvoice)).toEqual([]);
  });

  test('two invoices on one purchase order cannot overspend it', async () => {
    const firstPdf = harness.extractor.register(
      'SPLIT-A-01',
      nimbusFields({
        invoiceNumber: 'NOS-SPLIT-A',
        invoiceDate: '2026-12-15',
        lineItems: [
          { description: 'Office chair', quantity: 6, unitRate: 500000, amount: 3000000 },
        ],
        subtotal: 3000000,
        tax: 540000,
        total: 3540000,
      }),
    );
    const secondPdf = harness.extractor.register(
      'SPLIT-B-02',
      nimbusFields({
        invoiceNumber: 'NOS-SPLIT-B',
        invoiceDate: '2026-12-16',
        lineItems: [
          { description: 'Office chair', quantity: 6, unitRate: 500000, amount: 3000000 },
        ],
        subtotal: 3000000,
        tax: 540000,
        total: 3540000,
      }),
    );
    const batchId = await uploadBatch(harness.app, [
      { fileName: 'split-a.pdf', buffer: firstPdf },
      { fileName: 'split-b.pdf', buffer: secondPdf },
    ]);
    const detail = await waitForBatch(harness.app, batchId, 2);

    const first = invoiceByFile(detail, 'split-a.pdf');
    expect(first.decision).toBe('APPROVE');
    const second = invoiceByFile(detail, 'split-b.pdf');
    expect(second.decision).toBe('HOLD');
    const overLimit = second.checks.find((check) => check.code === 'OVER_PO_LIMIT');
    expect(overLimit?.status).toBe('FAIL');
    expect(overLimit?.invoiceValue).toContain('35,400');
    expect(overLimit?.expectedValue).toContain('24,600');
    expect(failedCodes(second)).toEqual(['ITEM_MISMATCH', 'OVER_PO_LIMIT']);

    const reviewResponse = await request(harness.app)
      .post(`/api/invoices/${second.id}/review`)
      .send({
        action: 'APPROVE',
        reviewerName: 'Ravi Menon',
        note: 'Buyer confirmed extra spend on this PO.',
        verifiedByPhone: false,
      });
    expect(reviewResponse.status).toBe(202);
    const approved = await waitForInvoice(harness.app, second.id, (invoice) => {
      return invoice.decision === 'APPROVE';
    });
    expect(approved.reviews).toHaveLength(1);
    expect(approved.reviews[0]?.override).toBe(true);
    expect(approved.reviews[0]?.reviewerName).toBe('Ravi Menon');
    expect(approved.audit.some((event) => event.action === 'REVIEW_APPROVE')).toBe(true);
  });

  test('running the decide job again changes nothing', async () => {
    const pdf = harness.extractor.register(
      'IDEMPOTENT-01',
      nimbusFields({ invoiceNumber: 'NOS-IDEM-01', invoiceDate: '2026-12-17' }),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'idem.pdf', buffer: pdf }]);
    const detail = await waitForBatch(harness.app, batchId, 1);
    const invoice = invoiceByFile(detail, 'idem.pdf');
    expect(invoice.decision).toBe('APPROVE');

    const before = await harness.context.repos.invoices.getById(invoice.id);
    const firstRerun = await processDecideBatch(
      { repos: harness.context.repos, queues: harness.queues },
      batchId,
    );
    const secondRerun = await processDecideBatch(
      { repos: harness.context.repos, queues: harness.queues },
      batchId,
    );
    const after = await harness.context.repos.invoices.getById(invoice.id);
    expect(firstRerun).toBe(0);
    expect(secondRerun).toBe(0);
    expect(after).toEqual(before);
  });

  test('reads invoices in groups so one model request covers several files', async () => {
    harness.extractor.groupSizes.length = 0;
    const files: FileUpload[] = [];
    for (let index = 0; index < 5; index += 1) {
      files.push({
        fileName: `group-${index}.pdf`,
        buffer: harness.extractor.register(
          `GROUP-${index}`,
          nimbusFields({ invoiceNumber: `NOS-GROUP-${index}`, poNumber: null }),
        ),
      });
    }
    const batchId = await uploadBatch(harness.app, files);
    const detail = await waitForBatch(harness.app, batchId, 5);

    expect([...harness.extractor.groupSizes].sort()).toEqual([1, 4]);
    expect(detail.invoices.map((invoice) => invoice.fileName)).toEqual(
      files.map((file) => file.fileName),
    );
    expect(detail.invoices.every((invoice) => invoice.extractionSource === 'AI')).toBe(true);
  });

  test('stops retrying at once when the daily model limit is reached', async () => {
    const pdf = harness.extractor.registerFailure(
      'DAILY-LIMIT',
      new AiRequestError('Rate limit reached on requests per day (RPD)', 429),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'limit.pdf', buffer: pdf }]);
    const detail = await waitForBatch(harness.app, batchId, 1);

    const invoice = invoiceByFile(detail, 'limit.pdf');
    expect(invoice.decision).toBe('HOLD');
    expect(invoice.reason).toContain('after 1 attempt,');
    expect(invoice.reason).toContain('per day');
  });

  test('the same file twice in one batch approves the first and rejects the second as a duplicate', async () => {
    const pdf = harness.extractor.register(
      'TWICE-01',
      nimbusFields({ invoiceNumber: 'NOS-TWICE-01', invoiceDate: '2026-12-16' }),
    );
    const batchId = await uploadBatch(harness.app, [
      { fileName: 'twice-a.pdf', buffer: pdf },
      { fileName: 'twice-b.pdf', buffer: pdf },
    ]);
    const detail = await waitForBatch(harness.app, batchId, 2);

    const first = invoiceByFile(detail, 'twice-a.pdf');
    const second = invoiceByFile(detail, 'twice-b.pdf');
    expect(first.decision).toBe('APPROVE');
    expect(second.decision).toBe('REJECT');
    expect(failedCodes(second)).toContain('DUPLICATE');
    expect(second.checks.find((check) => check.code === 'DUPLICATE')?.message).toContain(first.id);
  });

  test('a held invoice uploaded again is held as a possible duplicate', async () => {
    const first = harness.extractor.register(
      'HELD-AGAIN-01',
      kaveriFields({ invoiceNumber: 'KAV-9001', bankAccount: '999999999999' }),
    );
    const firstBatch = await uploadBatch(harness.app, [{ fileName: 'held-1.pdf', buffer: first }]);
    const firstDetail = await waitForBatch(harness.app, firstBatch, 1);
    expect(invoiceByFile(firstDetail, 'held-1.pdf').decision).toBe('HOLD');

    const secondBatch = await uploadBatch(harness.app, [{ fileName: 'held-2.pdf', buffer: first }]);
    const secondDetail = await waitForBatch(harness.app, secondBatch, 1);
    const again = invoiceByFile(secondDetail, 'held-2.pdf');

    expect(again.decision).toBe('HOLD');
    expect(failedCodes(again)).toContain('POSSIBLE_DUPLICATE');
    expect(failedCodes(again)).toContain('BANK_MISMATCH');
  });

  test('a corrected copy can be uploaded after a correction was requested', async () => {
    const wrong = harness.extractor.register(
      'CORRECTION-01',
      kaveriFields({ invoiceNumber: 'KAV-9100', bankAccount: '999999999999' }),
    );
    const wrongBatch = await uploadBatch(harness.app, [{ fileName: 'wrong.pdf', buffer: wrong }]);
    const wrongInvoice = invoiceByFile(await waitForBatch(harness.app, wrongBatch, 1), 'wrong.pdf');
    await request(harness.app)
      .post(`/api/invoices/${wrongInvoice.id}/review`)
      .send({
        action: 'REQUEST_CORRECTION',
        reviewerName: 'Ravi Menon',
        note: 'Ask for the right bank details.',
        verifiedByPhone: false,
      })
      .expect(202);
    await waitForInvoice(
      harness.app,
      wrongInvoice.id,
      (invoice) => invoice.decision === 'CORRECTION_REQUESTED',
    );

    const fixed = harness.extractor.register(
      'CORRECTION-02',
      kaveriFields({ invoiceNumber: 'KAV-9100' }),
    );
    const fixedBatch = await uploadBatch(harness.app, [{ fileName: 'fixed.pdf', buffer: fixed }]);
    const corrected = invoiceByFile(await waitForBatch(harness.app, fixedBatch, 1), 'fixed.pdf');

    expect(corrected.decision).toBe('APPROVE');
    expect(failedCodes(corrected)).toEqual([]);
  });

  test('a proforma is held and a receipt is rejected', async () => {
    const proforma = harness.extractor.register(
      'PROFORMA-01',
      nimbusFields({ invoiceNumber: 'NOS-PRO-1', documentType: 'PROFORMA' }),
    );
    const receipt = harness.extractor.register(
      'RECEIPT-01',
      nimbusFields({ invoiceNumber: 'NOS-REC-1', documentType: 'RECEIPT' }),
    );
    const batchId = await uploadBatch(harness.app, [
      { fileName: 'proforma.pdf', buffer: proforma },
      { fileName: 'receipt.pdf', buffer: receipt },
    ]);
    const detail = await waitForBatch(harness.app, batchId, 2);

    const heldProforma = invoiceByFile(detail, 'proforma.pdf');
    expect(heldProforma.decision).toBe('HOLD');
    expect(failedCodes(heldProforma)).toContain('DOC_NOT_INVOICE');
    const rejectedReceipt = invoiceByFile(detail, 'receipt.pdf');
    expect(rejectedReceipt.decision).toBe('REJECT');
    expect(failedCodes(rejectedReceipt)).toContain('DOC_RECEIPT');
  });

  test('an AI timeout is retried and then held for manual review', async () => {
    const pdf = harness.extractor.registerFailure(
      'TIMEOUT-01',
      new AiRequestError('AI request failed: The operation timed out.', null),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'timeout.pdf', buffer: pdf }]);
    const invoice = invoiceByFile(await waitForBatch(harness.app, batchId, 1), 'timeout.pdf');

    expect(invoice.decision).toBe('HOLD');
    expect(invoice.reason).toContain('after 4 attempts');
    expect(invoice.reason).toContain('timed out');
    expect(invoice.stages.find((event) => event.stage === 'EXTRACT')?.status).toBe('FAILED');
  });

  test('the review queue lists holds with fraud first and then the oldest', async () => {
    const plain = harness.extractor.register(
      'QUEUE-PLAIN',
      missingNumberFields({ invoiceDate: '2026-12-10' }),
    );
    const fraud = harness.extractor.register(
      'QUEUE-FRAUD',
      kaveriFields({ invoiceNumber: 'KAV-9200', bankAccount: '999999999999' }),
    );
    const clean = harness.extractor.register(
      'QUEUE-CLEAN',
      nimbusFields({ invoiceNumber: 'NOS-QUEUE-1', invoiceDate: '2026-12-11' }),
    );
    const firstBatch = await uploadBatch(harness.app, [{ fileName: 'plain.pdf', buffer: plain }]);
    await waitForBatch(harness.app, firstBatch, 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const secondBatch = await uploadBatch(harness.app, [
      { fileName: 'fraud.pdf', buffer: fraud },
      { fileName: 'clean.pdf', buffer: clean },
    ]);
    await waitForBatch(harness.app, secondBatch, 2);

    const response = await request(harness.app).get('/api/review-queue');
    const body = z
      .object({
        items: z.array(
          z.object({
            fileName: z.string(),
            fraud: z.boolean(),
            failedCodes: z.array(z.string()),
            total: z.number().nullable(),
            currency: z.string().nullable(),
          }),
        ),
        total: z.number(),
        fraud: z.number(),
      })
      .parse(response.body);

    expect(body.items.map((item) => item.fileName)).toEqual(['fraud.pdf', 'plain.pdf']);
    expect(body.items[0]).toMatchObject({ fraud: true, failedCodes: ['BANK_MISMATCH'] });
    expect(body.items[1]).toMatchObject({ fraud: false, failedCodes: ['MISSING_FIELD'] });
    expect(body.total).toBe(2);
    expect(body.fraud).toBe(1);
  });

  test('a run mixing rupee, dollar and euro invoices keeps every currency apart in totals and report', async () => {
    const rupee = harness.extractor.register(
      'MIX-INR',
      nimbusFields({ invoiceNumber: 'NOS-MIX-1', invoiceDate: '2026-12-12' }),
    );
    const dollar = harness.extractor.register(
      'MIX-USD',
      nimbusFields({
        vendorName: 'Northwind Labs Inc',
        gstin: null,
        invoiceNumber: 'NW-MIX-1',
        poNumber: null,
        lineItems: [],
        subtotal: 630000,
        tax: 0,
        total: 630000,
        currency: 'USD',
        bankAccount: 'GB29NWBK60161331926819',
        ifsc: 'NWBKGB2L',
      }),
    );
    const euroReceipt = harness.extractor.register(
      'MIX-EUR',
      nimbusFields({
        documentType: 'RECEIPT',
        vendorName: 'Fabrikam GmbH',
        gstin: null,
        invoiceNumber: 'R-MIX-1',
        poNumber: null,
        lineItems: [],
        subtotal: 100000,
        tax: 19000,
        total: 119000,
        currency: 'EUR',
        bankAccount: null,
        ifsc: null,
      }),
    );
    const batchId = await uploadBatch(
      harness.app,
      [
        { fileName: 'rupee.pdf', buffer: rupee },
        { fileName: 'dollar.pdf', buffer: dollar },
        { fileName: 'euro-receipt.pdf', buffer: euroReceipt },
      ],
      'Month end import',
    );
    const detail = await waitForBatch(harness.app, batchId, 3);

    expect(invoiceByFile(detail, 'rupee.pdf').decision).toBe('APPROVE');
    const usd = invoiceByFile(detail, 'dollar.pdf');
    expect(usd.decision).toBe('HOLD');
    expect(usd.checks.find((check) => check.code === 'OVER_PO_LIMIT')?.status).toBe('SKIPPED');
    expect(usd.reason).not.toContain('\u20B9');
    expect(invoiceByFile(detail, 'euro-receipt.pdf').decision).toBe('REJECT');

    const dashboard = await request(harness.app).get(`/api/dashboard?batchId=${batchId}`);
    expect(dashboard.body).toMatchObject({
      totalInvoices: 3,
      amountsOnHold: [{ currency: 'USD', amount: 630000 }],
      currencies: ['INR', 'EUR', 'USD'],
    });

    const rejectedOnly = await request(harness.app).get(
      `/api/dashboard?batchId=${batchId}&decision=REJECT&currency=EUR`,
    );
    expect(rejectedOnly.body).toMatchObject({
      totalInvoices: 3,
      currencies: ['INR', 'EUR', 'USD'],
    });
    const euroFindings = (
      rejectedOnly.body as { findings: Array<{ code: string; amounts: unknown }> }
    ).findings;
    expect(euroFindings.every((finding) => JSON.stringify(finding.amounts).includes('EUR'))).toBe(
      true,
    );
    expect(euroFindings.every((finding) => !JSON.stringify(finding.amounts).includes('USD'))).toBe(
      true,
    );
    expect(euroFindings.map((finding) => finding.code)).toContain('DOC_RECEIPT');
    expect(euroFindings.map((finding) => finding.code)).not.toContain('OVER_PO_LIMIT');
    expect(
      (rejectedOnly.body as { vendorsAtRisk: Array<{ vendor: string }> }).vendorsAtRisk.map(
        (vendor) => vendor.vendor,
      ),
    ).toEqual(['Fabrikam GmbH']);

    const runs = await request(harness.app).get('/api/batches');
    expect(runs.body).toMatchObject({
      items: [{ name: 'Month end import', amountsOnHold: [{ currency: 'USD', amount: 630000 }] }],
    });
    expect(detail.name).toBe('Month end import');
    const selectedRuns = await request(harness.app).get(`/api/dashboard?batchIds=${batchId}`);
    expect(selectedRuns.body).toMatchObject({ totalInvoices: 3, batches: 1 });
    const noneSelected = await request(harness.app).get('/api/dashboard?batchIds=missing-run');
    expect(noneSelected.body).toMatchObject({ totalInvoices: 0, batches: 0 });

    const reportResponse = await request(harness.app)
      .get(`/api/batches/${batchId}/report`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(reportResponse.headers['content-disposition']).toContain(
      'filename="Month-end-import-report.pdf"',
    );
    const text = (await readPdf(Buffer.from(reportResponse.body as Buffer))).text;
    expect(text).toContain('$6,300.00');
    expect(text).toContain('Month end import');
    expect(text).toContain('7. Findings charts');
    expect(text).toContain('EUR 1,190.00');
    expect(text).toContain('Rs 29,500.00');
    expect(text).not.toContain('$29,500.00');
    expect(text).not.toContain('Rs 6,300.00');
    expect(text).toContain('Rs 29,500.00 + EUR 1,190.00 + $6,300.00');
  });

  test('the PDF report summarises a run and details held and rejected invoices', async () => {
    const approved = harness.extractor.register(
      'REPORT-OK',
      nimbusFields({ invoiceNumber: 'NOS-REPORT-1', invoiceDate: '2026-12-12' }),
    );
    const fraud = harness.extractor.register(
      'REPORT-FRAUD',
      kaveriFields({ invoiceNumber: 'KAV-9300', bankAccount: '999999999999' }),
    );
    const rejected = harness.extractor.register('REPORT-DUP', duplicateOrionFields());
    const batchId = await uploadBatch(harness.app, [
      { fileName: 'report-ok.pdf', buffer: approved },
      { fileName: 'report-fraud.pdf', buffer: fraud },
      { fileName: 'report-dup.pdf', buffer: rejected },
    ]);
    const finished = await waitForBatch(harness.app, batchId, 3);

    const original = invoiceByFile(finished, 'report-ok.pdf');
    const inline = await request(harness.app).get(`/api/invoices/${original.id}/pdf`);
    expect(inline.headers['content-disposition']).toContain('inline');
    const attached = await request(harness.app).get(`/api/invoices/${original.id}/pdf?download=1`);
    expect(attached.headers['content-disposition']).toContain('attachment');
    expect(attached.headers['content-disposition']).toContain('report-ok.pdf');

    const response = await request(harness.app)
      .get(`/api/batches/${batchId}/report`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('batch-report-');

    const dashboard = await request(harness.app).get(`/api/dashboard?batchId=${batchId}`);
    const codes = (dashboard.body as { findings: Array<{ code: string }> }).findings.map(
      (item) => item.code,
    );
    expect(codes).toContain('BANK_MISMATCH');
    expect(codes).toContain('DUPLICATE');

    const reading = await readPdf(Buffer.from(response.body as Buffer));
    expect(reading.hasTextLayer).toBe(true);
    for (const expected of [
      'Invoice batch report',
      '1. Run details',
      '2. Summary',
      '3. Findings and amount at risk',
      '4. Vendor records',
      '5. Invoice register',
      '6. Invoice details',
      'Amount at risk',
      'Zamp AI',
      'Approved vendor on file',
      'Correction requested',
      'report-ok.pdf',
      'report-fraud.pdf',
      'Failed checks',
      'Next action',
      'BANK_MISMATCH',
      'DUPLICATE',
      'Rs 29,500.00',
    ]) {
      expect(reading.text).toContain(expected);
    }
    expect(reading.text).not.toContain('\u20B9');

    await request(harness.app).get('/api/batches/does-not-exist/report').expect(404);
  });

  test('the invoice detail includes the vendor contact for the email draft', async () => {
    const pdf = harness.extractor.register(
      'CONTACT-01',
      kaveriFields({ invoiceNumber: 'KAV-9400', bankAccount: '999999999999' }),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'contact.pdf', buffer: pdf }]);
    const invoice = invoiceByFile(await waitForBatch(harness.app, batchId, 1), 'contact.pdf');

    const response = await request(harness.app).get(`/api/invoices/${invoice.id}`);
    const body = z
      .object({
        vendorContact: z
          .object({ name: z.string(), email: z.string(), phone: z.string() })
          .nullable(),
      })
      .parse(response.body);

    expect(body.vendorContact?.name).toBe('Kaveri Packaging');
    expect(body.vendorContact?.email).toContain('@');
    expect(body.vendorContact?.phone).not.toBe('');
  });

  test('requeue on startup resumes an invoice left mid extraction', async () => {
    const pdf = harness.extractor.register(
      'REQUEUE-01',
      nimbusFields({ invoiceNumber: 'NOS-REQUEUE-01', invoiceDate: '2026-12-19' }),
    );
    const invoice = makeInvoice({
      id: 'requeue-invoice',
      batchId: 'requeue-batch',
      fileName: 'requeue.pdf',
      status: 'EXTRACTING',
      stages: [
        {
          stage: 'READ',
          status: 'RUNNING',
          message: 'Reading the PDF file.',
          at: '2026-12-19T10:00:00.000Z',
        },
      ],
    });
    await harness.context.repos.pdfs.save(invoice.id, pdf);
    await harness.context.repos.invoices.create(invoice);
    await harness.context.repos.batches.create({
      id: invoice.batchId,
      submitterName: 'Asha Rao',
      submitterEmail: 'asha@company.example',
      createdAt: '2026-12-19T10:00:00.000Z',
      totalBytes: pdf.length,
      invoiceIds: [invoice.id],
    });

    const result = await requeueUnfinished({
      repos: harness.context.repos,
      queues: harness.queues,
    });
    expect(result).toEqual({ extractions: 1, batches: 0 });
    const detail = await waitForBatch(harness.app, invoice.batchId, 1);
    const decided = invoiceByFile(detail, 'requeue.pdf');
    expect(decided.decision).toBe('APPROVE');
    expect(decided.audit.some((event) => event.action === 'REQUEUED')).toBe(true);
  });
});

describe('API', () => {
  test('rejects invalid uploads with clear messages', async () => {
    const pdfBuffer = harness.extractor.register('VALIDATION-ONLY', nimbusFields());
    const emptyFiles = await request(harness.app)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'asha@company.example');
    expect(emptyFiles.status).toBe(400);
    expect(emptyFiles.body).toEqual({ error: 'Upload between 1 and 50 PDF files.' });

    const missingFields = await request(harness.app)
      .post('/api/batches')
      .attach('files', pdfBuffer, { filename: 'valid.pdf', contentType: 'application/pdf' });
    expect(missingFields.status).toBe(400);

    const badEmail = await request(harness.app)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'not-an-email')
      .attach('files', pdfBuffer, { filename: 'valid.pdf', contentType: 'application/pdf' });
    expect(badEmail.status).toBe(400);

    const notPdfType = await request(harness.app)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'asha@company.example')
      .attach('files', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(notPdfType.status).toBe(400);
    expect(errorMessage(notPdfType)).toContain('not a PDF');

    const fakePdf = await request(harness.app)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'asha@company.example')
      .attach('files', Buffer.from('not a pdf at all'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdf.status).toBe(400);
    expect(errorMessage(fakePdf)).toContain('not a PDF');

    const tooLarge = Buffer.concat([
      Buffer.from('%PDF-1.4\n', 'latin1'),
      Buffer.alloc(10 * 1024 * 1024 + 10, 32),
    ]);
    const largeResponse = await request(harness.app)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'asha@company.example')
      .attach('files', tooLarge, { filename: 'big.pdf', contentType: 'application/pdf' });
    expect(largeResponse.status).toBe(413);
    expect(errorMessage(largeResponse)).toContain('10 MB');

    let many = request(harness.app)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'asha@company.example');
    for (let index = 0; index < 51; index += 1) {
      many = many.attach('files', pdfBuffer, {
        filename: `file-${index}.pdf`,
        contentType: 'application/pdf',
      });
    }
    const tooMany = await many;
    expect(tooMany.status).toBe(400);
    expect(errorMessage(tooMany)).toContain('1 and 50');
  });

  test('upload shows a clear error when Redis storage is full', async () => {
    const pdfs = harness.context.repos.pdfs;
    const failingApp = createApp({
      repos: {
        ...harness.context.repos,
        pdfs: {
          save: () =>
            Promise.reject(new Error("OOM command not allowed when used memory > 'maxmemory'.")),
          get: (invoiceId: string) => pdfs.get(invoiceId),
          delete: (invoiceId: string) => pdfs.delete(invoiceId),
          deleteAll: () => pdfs.deleteAll(),
        },
      },
      queues: harness.queues,
    });
    const pdf = harness.extractor.register(
      'OOM-ONLY-01',
      nimbusFields({ invoiceNumber: 'NOS-OOM-01' }),
    );
    const response = await request(failingApp)
      .post('/api/batches')
      .field('submitterName', 'Asha Rao')
      .field('submitterEmail', 'asha@company.example')
      .attach('files', pdf, { filename: 'oom.pdf', contentType: 'application/pdf' });
    expect(response.status).toBe(507);
    expect(errorMessage(response)).toContain('Redis storage is full');
  });

  test('lists past runs newest first with decision counts and no seeded history', async () => {
    const empty = await request(harness.app).get('/api/batches');
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ items: [] });

    const first = harness.extractor.register(
      'HISTORY-A-01',
      nimbusFields({ invoiceNumber: 'NOS-HIST-A', invoiceDate: '2026-12-15' }),
    );
    const second = harness.extractor.register(
      'HISTORY-B-02',
      kaveriFields({ invoiceNumber: 'KAV-HIST-B', bankAccount: '999999999999' }),
    );
    const firstBatch = await uploadBatch(harness.app, [{ fileName: 'a.pdf', buffer: first }]);
    await waitForBatch(harness.app, firstBatch, 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const secondBatch = await uploadBatch(harness.app, [{ fileName: 'b.pdf', buffer: second }]);
    await waitForBatch(harness.app, secondBatch, 1);

    const list = await request(harness.app).get('/api/batches');
    const body = z
      .object({
        items: z.array(
          z.object({
            id: z.string(),
            totalInvoices: z.number(),
            decided: z.number(),
            pending: z.number(),
            approved: z.number(),
            held: z.number(),
            rejected: z.number(),
            amountsOnHold: z.array(z.object({ currency: z.string(), amount: z.number() })),
            complete: z.boolean(),
          }),
        ),
      })
      .parse(list.body);
    expect(body.items.map((item) => item.id)).toEqual([secondBatch, firstBatch]);
    expect(body.items[0]).toMatchObject({
      totalInvoices: 1,
      decided: 1,
      pending: 0,
      approved: 0,
      held: 1,
      rejected: 0,
      amountsOnHold: [{ currency: 'INR', amount: 2360000 }],
      complete: true,
    });
    expect(body.items[1]).toMatchObject({ approved: 1, held: 0, amountsOnHold: [] });
  });

  test('batch status, invoice list, PDF download and dashboard summary work', async () => {
    const fraudPdf = harness.extractor.register(
      'FRAUD-LIST-01',
      kaveriFields({ invoiceNumber: 'KAV-8001', bankAccount: '999999999999' }),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'fraud.pdf', buffer: fraudPdf }]);
    const detail = await waitForBatch(harness.app, batchId, 1);
    const fraud = invoiceByFile(detail, 'fraud.pdf');
    expect(fraud.decision).toBe('HOLD');
    expect(detail.progress.percentComplete).toBe(100);
    expect(detail.progress.total).toBe(1);

    const missingBatch = await request(harness.app).get('/api/batches/does-not-exist');
    expect(missingBatch.status).toBe(404);
    const missingInvoice = await request(harness.app).get('/api/invoices/does-not-exist');
    expect(missingInvoice.status).toBe(404);

    const pdfResponse = await request(harness.app)
      .get(`/api/invoices/${fraud.id}/pdf`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(pdfResponse.status).toBe(200);
    expect(pdfResponse.headers['content-type']).toContain('application/pdf');
    expect(
      Buffer.from(pdfResponse.body as Buffer)
        .subarray(0, 5)
        .toString('latin1'),
    ).toBe('%PDF-');

    const searchResponse = await request(harness.app).get(
      '/api/invoices?search=KAV-8001&decision=HOLD',
    );
    expect(searchResponse.status).toBe(200);
    const searchBody = z
      .object({ items: z.array(invoiceSchema), total: z.number().int() })
      .parse(searchResponse.body);
    expect(searchBody.total).toBe(1);
    expect(searchBody.items[0]?.id).toBe(fraud.id);

    const historyResponse = await request(harness.app).get('/api/invoices?decision=APPROVE');
    const historyBody = z
      .object({ items: z.array(invoiceSchema), total: z.number().int() })
      .parse(historyResponse.body);
    expect(historyBody.total).toBe(2);

    const dashboardResponse = await request(harness.app).get('/api/dashboard');
    expect(dashboardResponse.status).toBe(200);
    expect(dashboardResponse.body).toMatchObject({
      totalInvoices: 1,
      pending: 0,
      byDecision: { APPROVE: 0, HOLD: 1, REJECT: 0, CORRECTION_REQUESTED: 0 },
      amountsOnHold: [{ currency: 'INR', amount: 2360000 }],
      fraudHolds: 1,
      batches: 1,
    });

    const onlyRun = await request(harness.app).get(`/api/dashboard?batchId=${batchId}`);
    expect(onlyRun.body).toMatchObject({ totalInvoices: 1, batches: 1, fraudHolds: 1 });
    const otherRun = await request(harness.app).get('/api/dashboard?batchId=does-not-exist');
    expect(otherRun.body).toMatchObject({ totalInvoices: 0, batches: 0, fraudHolds: 0 });

    const uploadedOnly = await request(harness.app).get('/api/invoices?uploaded=true');
    const uploadedBody = z
      .object({ items: z.array(invoiceSchema), total: z.number().int() })
      .parse(uploadedOnly.body);
    expect(uploadedBody.total).toBe(1);
    expect(uploadedBody.items[0]?.fileName).toBe('fraud.pdf');

    const everything = await request(harness.app).get('/api/invoices');
    expect(z.object({ total: z.number() }).parse(everything.body).total).toBe(3);

    const secondPage = await request(harness.app).get('/api/invoices?pageSize=2&page=2');
    const pageBody = z
      .object({ items: z.array(invoiceSchema), total: z.number(), page: z.number() })
      .parse(secondPage.body);
    expect(pageBody).toMatchObject({ total: 3, page: 2 });
    expect(pageBody.items).toHaveLength(1);

    const searched = await request(harness.app).get('/api/invoices?uploaded=true&search=kaveri');
    expect(z.object({ total: z.number() }).parse(searched.body).total).toBe(1);
    const missed = await request(harness.app).get('/api/invoices?uploaded=true&search=zzz');
    expect(z.object({ total: z.number() }).parse(missed.body).total).toBe(0);
  });

  test('review actions enforce fraud confirmation, reject duplicates and support corrections', async () => {
    const fraudPdf = harness.extractor.register(
      'FRAUD-REVIEW-01',
      kaveriFields({ invoiceNumber: 'KAV-8101', bankAccount: '999999999999' }),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'fraud.pdf', buffer: fraudPdf }]);
    const detail = await waitForBatch(harness.app, batchId, 1);
    const fraud = invoiceByFile(detail, 'fraud.pdf');
    expect(fraud.decision).toBe('HOLD');

    const unconfirmed = await request(harness.app).post(`/api/invoices/${fraud.id}/review`).send({
      action: 'APPROVE',
      reviewerName: 'Ravi Menon',
      note: 'Looks fine.',
      verifiedByPhone: false,
    });
    expect(unconfirmed.status).toBe(400);
    expect(errorMessage(unconfirmed)).toContain('verified');

    const noNote = await request(harness.app)
      .post(`/api/invoices/${fraud.id}/review`)
      .send({ action: 'APPROVE', reviewerName: 'Ravi Menon', verifiedByPhone: true });
    expect(noNote.status).toBe(400);

    const confirmed = await request(harness.app).post(`/api/invoices/${fraud.id}/review`).send({
      action: 'APPROVE',
      reviewerName: 'Ravi Menon',
      note: 'Called Kaveri on the number on file; new account confirmed.',
      verifiedByPhone: true,
    });
    expect(confirmed.status).toBe(202);
    const approved = await waitForInvoice(
      harness.app,
      fraud.id,
      (invoice) => invoice.decision === 'APPROVE',
    );
    expect(approved.reviews[0]?.verifiedByPhone).toBe(true);
    expect(approved.reviews[0]?.override).toBe(true);
    expect(failedCodes(approved)).toEqual(['BANK_MISMATCH']);
    expect(approved.audit.some((event) => event.action === 'REVIEW_APPROVE')).toBe(true);

    const duplicatePdf = harness.extractor.register('DUP-REVIEW-01', duplicateOrionFields());
    const duplicateBatchId = await uploadBatch(harness.app, [
      { fileName: 'duplicate.pdf', buffer: duplicatePdf },
    ]);
    const duplicateDetail = await waitForBatch(harness.app, duplicateBatchId, 1);
    const duplicate = invoiceByFile(duplicateDetail, 'duplicate.pdf');
    expect(duplicate.decision).toBe('REJECT');
    expect(failedCodes(duplicate)).toContain('DUPLICATE');

    const approveRejected = await request(harness.app)
      .post(`/api/invoices/${duplicate.id}/review`)
      .send({
        action: 'APPROVE',
        reviewerName: 'Ravi Menon',
        note: 'Trying to approve a duplicate.',
        verifiedByPhone: false,
      });
    expect(approveRejected.status).toBe(409);
    expect(errorMessage(approveRejected)).toContain('rejected invoice cannot be approved');

    const missingPdf = harness.extractor.register('MISSING-REVIEW-01', missingNumberFields());
    const missingBatchId = await uploadBatch(harness.app, [
      { fileName: 'missing.pdf', buffer: missingPdf },
    ]);
    const missingDetail = await waitForBatch(harness.app, missingBatchId, 1);
    const missing = invoiceByFile(missingDetail, 'missing.pdf');
    expect(missing.decision).toBe('HOLD');
    expect(failedCodes(missing)).toEqual(['MISSING_FIELD']);

    const correction = await request(harness.app).post(`/api/invoices/${missing.id}/review`).send({
      action: 'REQUEST_CORRECTION',
      reviewerName: 'Ravi Menon',
      note: 'Ask Sahyadri for a numbered invoice.',
      verifiedByPhone: false,
    });
    expect(correction.status).toBe(202);
    const corrected = await waitForInvoice(
      harness.app,
      missing.id,
      (invoice) => invoice.decision === 'CORRECTION_REQUESTED',
    );
    expect(corrected.reviews[0]?.action).toBe('REQUEST_CORRECTION');
    expect(corrected.nextAction).toContain('corrected invoice');
  });

  test('re-running an invoice processes it again and history rows cannot be re-run', async () => {
    const pdf = harness.extractor.register(
      'RERUN-01',
      nimbusFields({ invoiceNumber: 'NOS-RERUN-01', invoiceDate: '2026-12-18' }),
    );
    const batchId = await uploadBatch(harness.app, [{ fileName: 'rerun.pdf', buffer: pdf }]);
    const detail = await waitForBatch(harness.app, batchId, 1);
    const invoice = invoiceByFile(detail, 'rerun.pdf');
    expect(invoice.decision).toBe('APPROVE');

    const rerun = await request(harness.app).post(`/api/invoices/${invoice.id}/rerun`).send({});
    expect(rerun.status).toBe(202);
    expect(rerun.body).toMatchObject({ accepted: true, invoiceId: invoice.id });

    const rerunDone = await waitForInvoice(harness.app, invoice.id, (current) => {
      return (
        current.status === 'DECIDED' &&
        current.audit.some((event) => {
          return event.action === 'RERUN_REQUESTED';
        })
      );
    });
    expect(rerunDone.decision).toBe('APPROVE');
    expect(rerunDone.id).toBe(invoice.id);

    const historyRerun = await request(harness.app)
      .post('/api/invoices/hist-inv-0045/rerun')
      .send({});
    expect(historyRerun.status).toBe(409);
  });

  test('serves bundled samples and CORS headers for the frontend only', async () => {
    const list = await request(harness.app).get('/api/samples');
    expect(list.status).toBe(200);
    const body = z
      .object({ items: z.array(z.object({ fileName: z.string(), sizeBytes: z.number() })) })
      .parse(list.body);
    expect(body.items).toHaveLength(11);
    expect(body.items[0]?.fileName).toBe('01-clean.pdf');

    const missing = await request(harness.app).get('/api/samples/..%2Fpackage.json');
    expect(missing.status).toBe(404);

    const allowed = await request(harness.app)
      .options('/api/batches')
      .set('Origin', 'http://localhost:3000');
    expect(allowed.status).toBe(204);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const blocked = await request(harness.app)
      .get('/api/settings')
      .set('Origin', 'http://evil.example');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('starts a run from the first 10 or 20 sample invoices on the server', async () => {
    const bad = await request(harness.app)
      .post('/api/samples/run')
      .send({ count: 50, submitterName: 'Asha Rao', submitterEmail: 'asha@company.example' });
    expect(bad.status).toBe(400);

    const started = await request(harness.app)
      .post('/api/samples/run')
      .send({ count: 10, submitterName: 'Asha Rao', submitterEmail: 'asha@company.example' });
    expect(started.status).toBe(201);
    const { batchId } = z.object({ batchId: z.string() }).parse(started.body);

    const batch = await waitForBatch(harness.app, batchId, 10);
    expect(batch.invoices).toHaveLength(10);
    expect(batch.invoices.map((invoice) => invoice.fileName)).toEqual(quickMix);
    expect(
      new Set(batch.invoices.map((invoice) => invoice.fileName.split('-')[1])).size,
    ).toBeGreaterThan(5);
    expect(batch.invoices.every((invoice) => invoice.status === 'DECIDED')).toBe(true);
  });

  test('settings can be read and updated and demo reset restores the seed', async () => {
    const initial = await request(harness.app).get('/api/settings');
    expect(initial.status).toBe(200);
    expect(initial.body).toEqual(DEFAULT_SETTINGS);

    const updated = await request(harness.app)
      .put('/api/settings')
      .send({ tolerancePercent: 5, toleranceCapPaise: 200000, approvalLimitPaise: 10000000 });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({
      tolerancePercent: 5,
      toleranceCapPaise: 200000,
      approvalLimitPaise: 10000000,
    });

    const badSettings = await request(harness.app)
      .put('/api/settings')
      .send({ tolerancePercent: -1, toleranceCapPaise: 200000, approvalLimitPaise: 10000000 });
    expect(badSettings.status).toBe(400);

    const reset = await request(harness.app).post('/api/demo/reset').send({});
    expect(reset.status).toBe(200);
    expect(reset.body).toEqual({ reset: true });

    const settingsAfterReset = await request(harness.app).get('/api/settings');
    expect(settingsAfterReset.body).toEqual(DEFAULT_SETTINGS);
    const invoicesAfterReset = await request(harness.app).get('/api/invoices');
    const listBody = z
      .object({ items: z.array(invoiceSchema), total: z.number().int() })
      .parse(invoicesAfterReset.body);
    expect(listBody.total).toBe(2);
    expect(listBody.items.every((item) => item.batchId === 'seed-history')).toBe(true);
  });
});
