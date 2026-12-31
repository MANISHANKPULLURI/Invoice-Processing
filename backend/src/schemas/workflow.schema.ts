import { z } from 'zod';
import { checkResultSchema, outcomeSchema } from './decision.schema';
import { evidenceSchema, extractionSourceSchema, invoiceFieldsSchema } from './invoice.schema';

export const stageSchema = z.enum(['READ', 'EXTRACT', 'VALIDATE', 'MATCH', 'DECIDE']);
export type Stage = z.infer<typeof stageSchema>;

export const stageStatusSchema = z.enum(['PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED']);
export type StageStatus = z.infer<typeof stageStatusSchema>;

export const stageEventSchema = z.object({
  stage: stageSchema,
  status: stageStatusSchema,
  message: z.string().min(1),
  at: z.iso.datetime(),
});
export type StageEvent = z.infer<typeof stageEventSchema>;

export const processingStatusSchema = z.enum([
  'QUEUED',
  'EXTRACTING',
  'EXTRACTED',
  'DECIDING',
  'DECIDED',
]);
export type ProcessingStatus = z.infer<typeof processingStatusSchema>;

export const reviewActionSchema = z.enum(['APPROVE', 'REJECT', 'REQUEST_CORRECTION']);
export type ReviewAction = z.infer<typeof reviewActionSchema>;

export const reviewRecordSchema = z.object({
  action: reviewActionSchema,
  reviewerName: z.string().trim().min(1),
  note: z.string().trim().min(1),
  verifiedByPhone: z.boolean(),
  override: z.boolean(),
  at: z.iso.datetime(),
});
export type ReviewRecord = z.infer<typeof reviewRecordSchema>;

export const auditEventSchema = z.object({
  at: z.iso.datetime(),
  actor: z.string().min(1),
  action: z.string().min(1),
  detail: z.string(),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

export const invoiceSchema = z.object({
  id: z.string().min(1),
  batchId: z.string().min(1),
  fileName: z.string().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  sequence: z.number().int().nonnegative(),
  submitterName: z.string().min(1),
  submitterEmail: z.email(),
  createdAt: z.iso.datetime(),
  status: processingStatusSchema,
  decision: outcomeSchema.nullable(),
  reason: z.string().nullable(),
  nextAction: z.string().nullable(),
  fields: invoiceFieldsSchema.nullable(),
  evidence: evidenceSchema.nullable(),
  extractionSource: extractionSourceSchema.nullable(),
  hasTextLayer: z.boolean().nullable(),
  stages: z.array(stageEventSchema),
  checks: z.array(checkResultSchema),
  reviews: z.array(reviewRecordSchema),
  audit: z.array(auditEventSchema),
});
export type Invoice = z.infer<typeof invoiceSchema>;

export const batchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120).nullable().optional(),
  submitterName: z.string().min(1),
  submitterEmail: z.email(),
  createdAt: z.iso.datetime(),
  totalBytes: z.number().int().nonnegative(),
  invoiceIds: z.array(z.string().min(1)).min(1),
});
export type Batch = z.infer<typeof batchSchema>;

export const historyEntrySchema = z.object({
  id: z.string().min(1),
  approvedAt: z.iso.datetime(),
  detail: z.string().min(1),
  fields: invoiceFieldsSchema,
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;
