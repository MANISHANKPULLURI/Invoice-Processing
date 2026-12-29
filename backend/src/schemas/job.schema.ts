import { z } from 'zod';
import { reviewActionSchema } from './workflow.schema';

export const extractJobDataSchema = z.object({
  kind: z.literal('EXTRACT'),
  invoiceIds: z.array(z.string().min(1)).min(1),
  batchId: z.string().min(1),
});
export type ExtractJobData = z.infer<typeof extractJobDataSchema>;

export const decideBatchJobDataSchema = z.object({
  kind: z.literal('DECIDE_BATCH'),
  batchId: z.string().min(1),
});
export type DecideBatchJobData = z.infer<typeof decideBatchJobDataSchema>;

export const reviewJobDataSchema = z.object({
  kind: z.literal('REVIEW'),
  invoiceId: z.string().min(1),
  action: reviewActionSchema,
  reviewerName: z.string().trim().min(1),
  note: z.string().trim().min(1),
  verifiedByPhone: z.boolean(),
});
export type ReviewJobData = z.infer<typeof reviewJobDataSchema>;

export const decideJobDataSchema = z.discriminatedUnion('kind', [
  decideBatchJobDataSchema,
  reviewJobDataSchema,
]);
export type DecideJobData = z.infer<typeof decideJobDataSchema>;
