import { z } from 'zod';
import { evidenceSchema, invoiceFieldsSchema, rawInvoiceFieldsSchema } from './invoice.schema';

export const aiExtractionResponseSchema = z.object({
  fields: rawInvoiceFieldsSchema,
  evidence: z.record(z.string(), z.string().nullable()),
});
export type AiExtractionResponse = z.infer<typeof aiExtractionResponseSchema>;

export const aiBatchResponseSchema = z.object({
  documents: z.array(
    z.object({
      index: z.number().int(),
      fields: rawInvoiceFieldsSchema,
      evidence: z.record(z.string(), z.string().nullable()),
    }),
  ),
});
export type AiBatchResponse = z.infer<typeof aiBatchResponseSchema>;

export const groqChatResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable(),
        }),
      }),
    )
    .min(1),
});
export type GroqChatResponse = z.infer<typeof groqChatResponseSchema>;

export const savedExtractionFileSchema = z.object({
  fileName: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  hasTextLayer: z.boolean(),
  fields: invoiceFieldsSchema,
  evidence: evidenceSchema,
});
export type SavedExtractionFile = z.infer<typeof savedExtractionFileSchema>;
