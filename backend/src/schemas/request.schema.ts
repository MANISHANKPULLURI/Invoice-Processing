import { z } from 'zod';
import { processingStatusSchema, reviewActionSchema } from './workflow.schema';

export const uploadFieldsSchema = z.object({
  submitterName: z.string().trim().min(1, 'Submitter name is required.').max(120),
  submitterEmail: z.email('Enter a valid submitter email.'),
  runName: z.string().trim().max(120, 'Keep the run name under 120 characters.').optional(),
});
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

export const SAMPLE_RUN_SIZES = [10, 20] as const;

export const runSamplesSchema = uploadFieldsSchema.extend({
  count: z.union([z.literal(10), z.literal(20)]),
});
export type RunSamplesRequest = z.infer<typeof runSamplesSchema>;

export const reviewRequestSchema = z.object({
  action: reviewActionSchema,
  reviewerName: z.string().trim().min(1, 'Reviewer name is required.').max(120),
  note: z.string().trim().min(1, 'A note is required.').max(2000),
  verifiedByPhone: z.boolean().default(false),
});
export type ReviewRequest = z.infer<typeof reviewRequestSchema>;

export const dashboardQuerySchema = z.object({
  batchId: z.string().min(1).optional(),
  batchIds: z.string().max(4000).optional(),
  decision: z.enum(['HOLD', 'REJECT']).optional(),
  currency: z.string().trim().min(1).max(8).optional(),
});

export const listInvoicesQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  decision: z.enum(['APPROVE', 'HOLD', 'REJECT', 'CORRECTION_REQUESTED', 'PENDING']).optional(),
  status: processingStatusSchema.optional(),
  batchId: z.string().min(1).optional(),
  batchIds: z.string().max(4000).optional(),
  uploaded: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
