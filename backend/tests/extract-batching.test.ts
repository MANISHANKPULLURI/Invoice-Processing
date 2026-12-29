import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { ExtractionCacheRepository } from '../src/interfaces/extraction-cache.repository';
import type { InvoiceExtractor } from '../src/interfaces/invoice-extractor';
import type { ExtractionResult, InvoiceFields } from '../src/schemas/invoice.schema';
import { CachingExtractor } from '../src/services/caching-extractor';
import {
  AiRequestError,
  GroqExtractor,
  isDailyLimitError,
  type FetchLike,
} from '../src/services/groq-extractor';
import {
  SavedExtractionFallbackExtractor,
  loadSavedExtractions,
} from '../src/services/saved-extractions';
import { chunk } from '../src/utils/chunk';

const samplesDir = join(import.meta.dir, '..', 'samples');

const bodySchema = z.object({
  model: z.string(),
  messages: z.array(z.object({ role: z.string(), content: z.unknown() })),
});

/**
 * Reads a bundled sample PDF.
 */
function sample(name: string): Promise<Buffer> {
  return readFile(join(samplesDir, name));
}

/**
 * Builds raw AI fields for one vendor name.
 */
function rawFields(vendorName: string, invoiceNumber: string) {
  return {
    documentType: 'TAX_INVOICE',
    vendorName,
    gstin: null,
    invoiceNumber,
    invoiceDate: '10/12/2026',
    poNumber: 'PO-1001',
    lineItems: [],
    subtotal: null,
    delivery: null,
    packing: null,
    otherCharges: null,
    discount: null,
    tax: null,
    total: '59,000.00',
    currency: 'INR',
    bankAccount: null,
    ifsc: null,
  };
}

/**
 * Builds a batch reply for the given document list, in order.
 */
function batchReply(names: string[], skip: number[] = []): string {
  return JSON.stringify({
    documents: names
      .map((name, position) => ({
        index: position + 1,
        fields: rawFields(name, `INV-${position + 1}`),
        evidence: { vendorName: name },
      }))
      .filter((_, position) => !skip.includes(position + 1)),
  });
}

/**
 * Builds a single-document reply.
 */
function singleReply(name: string): string {
  return JSON.stringify({ fields: rawFields(name, 'INV-9'), evidence: { vendorName: name } });
}

/**
 * Wraps assistant content in a chat completion response.
 */
function ok(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
}

/**
 * Builds a mock fetch that records each request body and answers from a queue.
 */
function mockFetch(replies: Array<() => Response>): {
  fetchImpl: FetchLike;
  bodies: Array<z.infer<typeof bodySchema>>;
} {
  const bodies: Array<z.infer<typeof bodySchema>> = [];
  const fetchImpl: FetchLike = (_url, init) => {
    bodies.push(
      bodySchema.parse(JSON.parse(typeof init.body === 'string' ? init.body : '{}') as unknown),
    );
    const next = replies[bodies.length - 1];
    return Promise.resolve(next ? next() : new Response('{}', { status: 500 }));
  };
  return { fetchImpl, bodies };
}

/**
 * Creates an extractor with a fallback model wired to the mock fetch.
 */
function makeExtractor(fetchImpl: FetchLike): GroqExtractor {
  return new GroqExtractor({
    apiKey: 'k',
    textModel: 'main-model',
    visionModel: 'vision-model',
    fallbackModel: 'fallback-model',
    fetchImpl,
  });
}

/**
 * Returns the vendor name of an extraction outcome or fails the test.
 */
function vendorOf(outcome: ExtractionResult | Error | undefined): string | null {
  if (outcome === undefined || outcome instanceof Error) {
    throw new Error('Expected an extraction result.');
  }
  return outcome.fields.vendorName;
}

describe('GroqExtractor.extractMany', () => {
  test('reads three text invoices with one request and keeps their order', async () => {
    const pdfs = await Promise.all([
      sample('01-clean.pdf'),
      sample('06-extra-kaveri-grid.pdf'),
      sample('07-extra-sahyadri-centered.pdf'),
    ]);
    const { fetchImpl, bodies } = mockFetch([() => ok(batchReply(['Alpha', 'Beta', 'Gamma']))]);

    const results = await makeExtractor(fetchImpl).extractMany(pdfs);

    expect(bodies).toHaveLength(1);
    const user = JSON.stringify(bodies[0]?.messages[1]?.content);
    expect(user).toContain('DOCUMENT 1');
    expect(user).toContain('DOCUMENT 3');
    expect(results.map(vendorOf)).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  test('re-reads a document the model left out with a single request', async () => {
    const pdfs = await Promise.all([sample('01-clean.pdf'), sample('06-extra-kaveri-grid.pdf')]);
    const { fetchImpl, bodies } = mockFetch([
      () => ok(batchReply(['Alpha', 'Beta'], [2])),
      () => ok(singleReply('Beta again')),
    ]);

    const results = await makeExtractor(fetchImpl).extractMany(pdfs);

    expect(bodies).toHaveLength(2);
    expect(results.map(vendorOf)).toEqual(['Alpha', 'Beta again']);
  });

  test('sends a scan on its own to the vision model', async () => {
    const pdfs = await Promise.all([
      sample('01-clean.pdf'),
      sample('02-scan-no-number.pdf'),
      sample('06-extra-kaveri-grid.pdf'),
    ]);
    const { fetchImpl, bodies } = mockFetch([
      () => ok(batchReply(['Alpha', 'Beta'])),
      () => ok(singleReply('Scanned')),
    ]);

    const results = await makeExtractor(fetchImpl).extractMany(pdfs);

    expect(bodies.map((body) => body.model)).toEqual(['main-model', 'vision-model']);
    expect(results.map(vendorOf)).toEqual(['Alpha', 'Scanned', 'Beta']);
  });

  test('uses the fallback model when the main model is rate limited', async () => {
    const pdfs = await Promise.all([sample('01-clean.pdf'), sample('06-extra-kaveri-grid.pdf')]);
    const { fetchImpl, bodies } = mockFetch([
      () => new Response('{"error":{"message":"Rate limit reached"}}', { status: 429 }),
      () => ok(batchReply(['Alpha', 'Beta'])),
    ]);

    const results = await makeExtractor(fetchImpl).extractMany(pdfs);

    expect(bodies.map((body) => body.model)).toEqual(['main-model', 'fallback-model']);
    expect(results.map(vendorOf)).toEqual(['Alpha', 'Beta']);
  });

  test('returns an error for every text invoice when the request fails', async () => {
    const pdfs = await Promise.all([sample('01-clean.pdf'), sample('06-extra-kaveri-grid.pdf')]);
    const { fetchImpl, bodies } = mockFetch([() => new Response('oops', { status: 500 })]);

    const results = await makeExtractor(fetchImpl).extractMany(pdfs);

    expect(bodies).toHaveLength(1);
    expect(results.every((outcome) => outcome instanceof AiRequestError)).toBe(true);
  });

  test('reports a corrupt file on its own without stopping the others', async () => {
    const pdfs = [Buffer.from('%PDF-1.4 broken'), await sample('01-clean.pdf')];
    const { fetchImpl } = mockFetch([() => ok(singleReply('Alpha'))]);

    const results = await makeExtractor(fetchImpl).extractMany(pdfs);

    expect(results[0]).toBeInstanceOf(Error);
    expect(vendorOf(results[1])).toBe('Alpha');
  });
});

describe('GroqExtractor model settings', () => {
  test('limits reasoning and sizes the output only for gpt-oss models', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl: FetchLike = (_url, init) => {
      bodies.push(
        JSON.parse(typeof init.body === 'string' ? init.body : '{}') as Record<string, unknown>,
      );
      return Promise.resolve(ok(singleReply('Alpha')));
    };
    const gptOss = new GroqExtractor({
      apiKey: 'k',
      textModel: 'openai/gpt-oss-120b',
      visionModel: 'vision-model',
      fetchImpl,
    });
    const plain = new GroqExtractor({
      apiKey: 'k',
      textModel: 'other-model',
      visionModel: 'vision-model',
      fetchImpl,
    });
    const pdf = await sample('01-clean.pdf');

    await gptOss.extract(pdf);
    await plain.extract(pdf);

    expect(bodies[0]?.reasoning_effort).toBe('low');
    expect(bodies[0]?.max_completion_tokens).toBe(2300);
    expect(bodies[1]?.reasoning_effort).toBeUndefined();
    expect(bodies[1]?.max_completion_tokens).toBeUndefined();
  });
});

describe('isDailyLimitError', () => {
  test('recognises the per day request limit but not a per minute limit', () => {
    const daily = new AiRequestError('Rate limit reached on requests per day (RPD)', 429);
    const minute = new AiRequestError('Rate limit reached on tokens per minute (TPM)', 429);

    expect(isDailyLimitError(daily)).toBe(true);
    expect(isDailyLimitError(minute)).toBe(false);
    expect(isDailyLimitError(new Error('per day'))).toBe(false);
  });
});

/**
 * Builds a minimal extraction result with the given source.
 */
function fakeResult(vendor: string, source: 'AI' | 'SAVED'): ExtractionResult {
  const fields = {
    ...rawFields(vendor, 'X-1'),
    lineItems: [],
    total: 100,
  } as unknown as InvoiceFields;
  return { fields, evidence: {}, source, hasTextLayer: true };
}

/**
 * Builds an in-memory extraction cache for tests.
 */
function memoryCache(): ExtractionCacheRepository & { size: () => number } {
  const store = new Map<string, ExtractionResult>();
  return {
    get: (key) => Promise.resolve(store.get(key) ?? null),
    set: (key, result) => {
      store.set(key, result);
      return Promise.resolve();
    },
    size: () => store.size,
  };
}

describe('CachingExtractor', () => {
  test('calls the model once for repeated and duplicate files', async () => {
    const received: number[] = [];
    const inner: InvoiceExtractor = {
      extract: () => Promise.resolve(fakeResult('Single', 'AI')),
      extractMany: (pdfs) => {
        received.push(pdfs.length);
        return Promise.resolve(pdfs.map((_, index) => fakeResult(`Doc ${index}`, 'AI')));
      },
    };
    const cache = memoryCache();
    const extractor = new CachingExtractor(inner, cache);
    const a = Buffer.from('%PDF-1.4 a');
    const b = Buffer.from('%PDF-1.4 b');

    const first = await extractor.extractMany([a, b, a]);
    const second = await extractor.extractMany([b, a]);

    expect(received).toEqual([2]);
    expect(cache.size()).toBe(2);
    expect(first.map(vendorOf)).toEqual(['Doc 0', 'Doc 1', 'Doc 0']);
    expect(second.map(vendorOf)).toEqual(['Doc 1', 'Doc 0']);
  });

  test('never caches saved extractions or errors', async () => {
    const inner: InvoiceExtractor = {
      extract: () => Promise.resolve(fakeResult('Saved', 'SAVED')),
      extractMany: () => Promise.resolve([fakeResult('Saved', 'SAVED'), new Error('boom')]),
    };
    const cache = memoryCache();
    const extractor = new CachingExtractor(inner, cache);

    await extractor.extractMany([Buffer.from('one'), Buffer.from('two')]);
    await extractor.extract(Buffer.from('three'));

    expect(cache.size()).toBe(0);
  });
});

describe('SavedExtractionFallbackExtractor.extractMany', () => {
  test('uses the saved extraction for a bundled sample whose batch reading failed', async () => {
    const saved = await loadSavedExtractions(samplesDir);
    const primary: InvoiceExtractor = {
      extract: () => Promise.reject(new Error('down')),
      extractMany: (pdfs) => Promise.resolve(pdfs.map(() => new Error('down'))),
    };
    const extractor = new SavedExtractionFallbackExtractor(primary, saved);

    const results = await extractor.extractMany([
      await sample('01-clean.pdf'),
      Buffer.from('%PDF-1.4 unknown'),
    ]);

    expect(results[0]).not.toBeInstanceOf(Error);
    expect((results[0] as ExtractionResult).source).toBe('SAVED');
    expect(results[1]).toBeInstanceOf(Error);
  });
});

describe('chunk', () => {
  test('splits a list into ordered groups', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
    expect(chunk([1, 2], 5)).toEqual([[1, 2]]);
  });
});
