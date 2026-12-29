import type { AppContext } from '../interfaces/app-context';
import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import { createDecideWorker } from './decide.worker';
import { createExtractWorker } from './extract.worker';

export interface StartWorkersOptions {
  context: AppContext;
  extractor: InvoiceExtractor;
  redisUrl: string;
  prefix: string;
  rateMax: number;
  rateDurationMs: number;
  extractConcurrency?: number;
  backoffBaseMs?: number;
  rateLimitBackoffMs?: number;
  decideConcurrency?: number;
}

export interface RunningWorkers {
  close(): Promise<void>;
}

/**
 * Starts the extract and decide workers and returns a handle that closes both.
 */
export function startWorkers(options: StartWorkersOptions): RunningWorkers {
  const extractWorker = createExtractWorker({
    context: options.context,
    extractor: options.extractor,
    redisUrl: options.redisUrl,
    prefix: options.prefix,
    rateMax: options.rateMax,
    rateDurationMs: options.rateDurationMs,
    concurrency: options.extractConcurrency,
    backoffBaseMs: options.backoffBaseMs,
    rateLimitBackoffMs: options.rateLimitBackoffMs,
  });
  const decideWorker = createDecideWorker({
    context: options.context,
    redisUrl: options.redisUrl,
    prefix: options.prefix,
    concurrency: options.decideConcurrency,
  });
  return {
    async close(): Promise<void> {
      await Promise.all([extractWorker.close(), decideWorker.close()]);
    },
  };
}
