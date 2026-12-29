import { Queue } from 'bullmq';
import { createRedisConnection } from '../config/redis';
import {
  DECIDE_BATCH_ATTEMPTS,
  DECIDE_QUEUE_NAME,
  EXTRACT_ATTEMPTS,
  EXTRACT_BACKOFF_MS,
  EXTRACT_QUEUE_NAME,
  bullPrefix,
} from '../config/queue';
import type { JobQueues } from '../interfaces/job-queues';
import type { DecideJobData, ExtractJobData } from '../schemas/job.schema';

export interface RedisJobQueuesOptions {
  url: string;
  prefix: string;
  extractAttempts?: number;
  extractBackoffMs?: number;
}

export class RedisJobQueues implements JobQueues {
  readonly extractQueue: Queue<ExtractJobData>;
  readonly decideQueue: Queue<DecideJobData>;

  constructor(options: RedisJobQueuesOptions) {
    const prefix = bullPrefix(options.prefix);
    this.extractQueue = new Queue<ExtractJobData>(EXTRACT_QUEUE_NAME, {
      connection: createRedisConnection(options.url),
      prefix,
      defaultJobOptions: {
        attempts: options.extractAttempts ?? EXTRACT_ATTEMPTS,
        backoff: { type: 'exponential', delay: options.extractBackoffMs ?? EXTRACT_BACKOFF_MS },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });
    this.decideQueue = new Queue<DecideJobData>(DECIDE_QUEUE_NAME, {
      connection: createRedisConnection(options.url),
      prefix,
      defaultJobOptions: {
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });
  }

  /**
   * Adds an extraction job for one invoice.
   */
  async enqueueExtract(invoiceId: string, batchId: string): Promise<string> {
    const job = await this.extractQueue.add(EXTRACT_QUEUE_NAME, {
      kind: 'EXTRACT',
      invoiceId,
      batchId,
    });
    return job.id ?? '';
  }

  /**
   * Adds a batch decision job that walks invoices in upload order.
   */
  async enqueueDecideBatch(batchId: string): Promise<string> {
    const job = await this.decideQueue.add(
      DECIDE_QUEUE_NAME,
      { kind: 'DECIDE_BATCH', batchId },
      { attempts: DECIDE_BATCH_ATTEMPTS, backoff: { type: 'exponential', delay: 500 } },
    );
    return job.id ?? '';
  }

  /**
   * Adds a manual review job to the single decide queue.
   */
  async enqueueReview(data: Extract<DecideJobData, { kind: 'REVIEW' }>): Promise<string> {
    const job = await this.decideQueue.add(DECIDE_QUEUE_NAME, data);
    return job.id ?? '';
  }

  /**
   * Removes every waiting, active and finished job from both queues.
   */
  async clear(): Promise<void> {
    await Promise.all([
      this.extractQueue.obliterate({ force: true }),
      this.decideQueue.obliterate({ force: true }),
    ]);
  }

  /**
   * Closes both queue connections.
   */
  async close(): Promise<void> {
    await Promise.all([this.extractQueue.close(), this.decideQueue.close()]);
  }
}
