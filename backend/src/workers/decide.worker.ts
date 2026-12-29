import { Worker } from 'bullmq';
import { DECIDE_CONCURRENCY, DECIDE_QUEUE_NAME, bullPrefix } from '../config/queue';
import { createRedisConnection } from '../config/redis';
import type { AppContext } from '../interfaces/app-context';
import { decideJobDataSchema, type DecideJobData } from '../schemas/job.schema';
import { processDecideBatch } from '../services/decision.service';
import { shortError } from '../services/invoice-log';
import { applyReview } from '../services/review.service';

export interface DecideWorkerOptions {
  context: AppContext;
  redisUrl: string;
  prefix: string;
  concurrency?: number;
}

/**
 * Processes one decide job, either a batch walk or a manual review action.
 */
async function processDecide(options: DecideWorkerOptions, job: DecideJobData): Promise<unknown> {
  const data = decideJobDataSchema.parse(job);
  if (data.kind === 'DECIDE_BATCH') {
    const decided = await processDecideBatch(options.context, data.batchId);
    return { kind: data.kind, decided };
  }
  const invoice = await applyReview(options.context, data);
  return { kind: data.kind, invoiceId: invoice.id, decision: invoice.decision };
}

/**
 * Creates the single-concurrency decide worker.
 */
export function createDecideWorker(options: DecideWorkerOptions): Worker<DecideJobData> {
  const worker = new Worker<DecideJobData>(
    DECIDE_QUEUE_NAME,
    async (job) => processDecide(options, job.data),
    {
      connection: createRedisConnection(options.redisUrl),
      prefix: bullPrefix(options.prefix),
      concurrency: options.concurrency ?? DECIDE_CONCURRENCY,
    },
  );
  worker.on('failed', (job, error) => {
    if (job) {
      console.error(`Decide job ${job.id ?? 'unknown'} failed:`, shortError(error));
    }
  });
  worker.on('error', (error) => {
    console.error('Decide worker error:', error.message);
  });
  return worker;
}
