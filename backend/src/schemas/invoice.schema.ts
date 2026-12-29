import { z } from 'zod';

export const documentTypeSchema = z.enum([
  'TAX_INVOICE',
  'PROFORMA',
  'RECEIPT',
  'CREDIT_NOTE',
  'OTHER',
]);
export type DocumentType = z.infer<typeof documentTypeSchema>;

export const rawLineItemSchema = z.object({
  description: z.string().nullable(),
  quantity: z.string().nullable(),
  unitRate: z.string().nullable(),
  amount: z.string().nullable(),
});
export type RawLineItem = z.infer<typeof rawLineItemSchema>;

export const rawInvoiceFieldsSchema = z.object({
  documentType: documentTypeSchema,
  vendorName: z.string().nullable(),
  gstin: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  invoiceDate: z.string().nullable(),
  poNumber: z.string().nullable(),
  lineItems: z.array(rawLineItemSchema),
  subtotal: z.string().nullable(),
  delivery: z.string().nullable(),
  packing: z.string().nullable(),
  otherCharges: z.string().nullable(),
  discount: z.string().nullable(),
  tax: z.string().nullable(),
  total: z.string().nullable(),
  currency: z.string().nullable(),
  bankAccount: z.string().nullable(),
  ifsc: z.string().nullable(),
});
export type RawInvoiceFields = z.infer<typeof rawInvoiceFieldsSchema>;

const paiseSchema = z.number().int();

export const lineItemSchema = z.object({
  description: z.string().nullable(),
  quantity: z.number().nullable(),
  unitRate: paiseSchema.nullable(),
  amount: paiseSchema.nullable(),
});
export type LineItem = z.infer<typeof lineItemSchema>;

export const invoiceFieldsSchema = z.object({
  documentType: documentTypeSchema,
  vendorName: z.string().nullable(),
  gstin: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  invoiceDate: z.iso.date().nullable(),
  poNumber: z.string().nullable(),
  lineItems: z.array(lineItemSchema),
  subtotal: paiseSchema.nullable(),
  delivery: paiseSchema.nullable(),
  packing: paiseSchema.nullable(),
  otherCharges: paiseSchema.nullable(),
  discount: paiseSchema.nullable(),
  tax: paiseSchema.nullable(),
  total: paiseSchema.nullable(),
  currency: z.string().nullable(),
  bankAccount: z.string().nullable(),
  ifsc: z.string().nullable(),
});
export type InvoiceFields = z.infer<typeof invoiceFieldsSchema>;

export const extractionSourceSchema = z.enum(['AI', 'SAVED']);
export type ExtractionSource = z.infer<typeof extractionSourceSchema>;

export const evidenceSchema = z.record(z.string(), z.string());
export type Evidence = z.infer<typeof evidenceSchema>;

export const extractionResultSchema = z.object({
  fields: invoiceFieldsSchema,
  evidence: evidenceSchema,
  source: extractionSourceSchema,
  hasTextLayer: z.boolean(),
});
export type ExtractionResult = z.infer<typeof extractionResultSchema>;
