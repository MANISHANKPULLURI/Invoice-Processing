import { z } from 'zod';
import { processingStatusSchema, reviewActionSchema } from './workflow.schema';

export const uploadFieldsSchema = z.object({
  submitterName: z.string().trim().min(1, 'Submitter name is required.').max(120),
  submitterEmail: z.email('Enter a valid submitter email.'),
});
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

export const reviewRequestSchema = z.object({
  action: reviewActionSchema,
  reviewerName: z.string().trim().min(1, 'Reviewer name is required.').max(120),
  note: z.string().trim().min(1, 'A note is required.').max(2000),
  verifiedByPhone: z.boolean().default(false),
});
export type ReviewRequest = z.infer<typeof reviewRequestSchema>;

export const listInvoicesQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  decision: z.enum(['APPROVE', 'HOLD', 'REJECT', 'CORRECTION_REQUESTED', 'PENDING']).optional(),
  status: processingStatusSchema.optional(),
  batchId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
