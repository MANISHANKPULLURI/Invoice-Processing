import type { ReviewJobData } from '../schemas/job.schema';

export interface JobQueues {
  enqueueExtract(invoiceId: string, batchId: string): Promise<string>;
  enqueueDecideBatch(batchId: string): Promise<string>;
  enqueueReview(data: ReviewJobData): Promise<string>;
  clear(): Promise<void>;
  close(): Promise<void>;
}
