import type { Outcome, Stage } from './types';

export const STAGES: Array<{ stage: Stage; label: string }> = [
  { stage: 'READ', label: 'Read' },
  { stage: 'EXTRACT', label: 'Extract' },
  { stage: 'VALIDATE', label: 'Validate' },
  { stage: 'MATCH', label: 'Match' },
  { stage: 'DECIDE', label: 'Decide' },
];

export const DECISION_LABEL: Record<Outcome, string> = {
  APPROVE: 'Approve',
  HOLD: 'Hold',
  REJECT: 'Reject',
  CORRECTION_REQUESTED: 'Correction requested',
};

export const DECISION_STYLE: Record<Outcome, string> = {
  APPROVE: 'bg-emerald-50 text-emerald-800 ring-emerald-600/30',
  HOLD: 'bg-amber-50 text-amber-800 ring-amber-600/30',
  REJECT: 'bg-red-50 text-red-800 ring-red-600/30',
  CORRECTION_REQUESTED: 'bg-slate-100 text-slate-700 ring-slate-500/30',
};

export const FIELD_LABELS: Array<{ key: string; label: string }> = [
  { key: 'documentType', label: 'Document type' },
  { key: 'vendorName', label: 'Vendor' },
  { key: 'gstin', label: 'GSTIN' },
  { key: 'invoiceNumber', label: 'Invoice number' },
  { key: 'invoiceDate', label: 'Invoice date' },
  { key: 'poNumber', label: 'PO number' },
  { key: 'subtotal', label: 'Subtotal' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'packing', label: 'Packing' },
  { key: 'otherCharges', label: 'Other charges' },
  { key: 'discount', label: 'Discount' },
  { key: 'tax', label: 'Tax' },
  { key: 'total', label: 'Total' },
  { key: 'currency', label: 'Currency' },
  { key: 'bankAccount', label: 'Bank account' },
  { key: 'ifsc', label: 'IFSC' },
];

export const MONEY_KEYS = new Set([
  'subtotal',
  'delivery',
  'packing',
  'otherCharges',
  'discount',
  'tax',
  'total',
]);
