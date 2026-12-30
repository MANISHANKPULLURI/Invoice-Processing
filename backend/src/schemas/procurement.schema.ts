import { z } from 'zod';

const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z][A-Z][0-9A-Z]$/;
const routingCodePattern = /^(?:[A-Z]{4}0[A-Z0-9]{6}|[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)$/;

export const vendorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  gstin: z.string().regex(gstinPattern).nullable(),
  email: z.email(),
  phone: z.string().min(1),
  bankAccount: z.string().regex(/^[0-9A-Z]+$/),
  ifsc: z.string().regex(routingCodePattern),
});
export type Vendor = z.infer<typeof vendorSchema>;

export const purchaseOrderItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().positive(),
  unitRatePaise: z.number().int().nonnegative(),
});
export type PurchaseOrderItem = z.infer<typeof purchaseOrderItemSchema>;

export const purchaseOrderSchema = z.object({
  poNumber: z.string().min(1),
  vendorId: z.string().min(1),
  items: z.array(purchaseOrderItemSchema).min(1),
  totalPaise: z.number().int().positive(),
  currency: z.string().min(3).optional(),
  allowExtraCharges: z.boolean(),
});
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>;

export const settingsSchema = z.object({
  tolerancePercent: z.number().min(0).max(100),
  toleranceCapPaise: z.number().int().nonnegative(),
  approvalLimitPaise: z.number().int().positive(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  tolerancePercent: 2,
  toleranceCapPaise: 100_000,
  approvalLimitPaise: 50_000_000,
};
