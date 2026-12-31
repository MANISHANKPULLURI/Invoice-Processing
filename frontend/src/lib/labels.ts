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

export const CHECK_INFO: Record<string, { title: string; finding: string; explain: string }> = {
  DOC_RECEIPT: {
    title: 'Not a receipt',
    finding: 'Receipt, not an invoice',
    explain: 'A receipt proves an earlier payment, so it is never paid again.',
  },
  DOC_NOT_INVOICE: {
    title: 'Is a real tax invoice',
    finding: 'Not a tax invoice',
    explain: 'Proforma invoices and credit notes are not bills we can pay.',
  },
  MISSING_FIELD: {
    title: 'Key details are present',
    finding: 'Required details missing',
    explain: 'Invoice number, date, vendor, total and bank details must all be on the invoice.',
  },
  TEXT_MISMATCH: {
    title: 'Matches the PDF text',
    finding: 'Does not match the PDF text',
    explain: 'The values read by the AI must really appear in the PDF.',
  },
  INVALID_VALUE: {
    title: 'Values make sense',
    finding: 'Invalid value',
    explain: 'The total is above zero, in rupees, and the date is not in the future.',
  },
  ARITHMETIC: {
    title: 'The numbers add up',
    finding: 'Figures do not add up',
    explain:
      'Line items add to the subtotal, and the subtotal plus tax and charges gives the total.',
  },
  UNKNOWN_VENDOR: {
    title: 'Approved vendor',
    finding: 'Vendor not approved',
    explain: 'The vendor name and GSTIN must match a vendor we have approved.',
  },
  BANK_MISMATCH: {
    title: 'Bank account matches our records',
    finding: 'Bank details differ',
    explain: 'A changed bank account is a common fraud, so it must match the vendor on file.',
  },
  DUPLICATE: {
    title: 'Not already paid',
    finding: 'Duplicate invoice',
    explain: 'No approved invoice from this vendor has the same invoice number.',
  },
  POSSIBLE_DUPLICATE: {
    title: 'Not a likely repeat',
    finding: 'Possible duplicate',
    explain: 'No held or approved invoice has the same vendor, total and date.',
  },
  PO_INVALID: {
    title: 'Valid purchase order',
    finding: 'PO missing or wrong',
    explain: 'The PO must exist and belong to this vendor.',
  },
  ITEM_MISMATCH: {
    title: 'Items match the order',
    finding: 'Items go beyond the PO',
    explain:
      'Items, rates, tax and quantities, counting earlier approved invoices, must not go beyond the purchase order.',
  },
  CHARGE_NOT_ALLOWED: {
    title: 'No unapproved extra charges',
    finding: 'Extra charge not allowed',
    explain: 'Delivery, packing and other charges are only allowed when the PO allows them.',
  },
  OVER_PO_LIMIT: {
    title: 'Within the order budget',
    finding: 'Over the PO budget',
    explain:
      'All approved invoices on this PO plus this one must stay within the PO total and tolerance.',
  },
  ABOVE_APPROVAL_LIMIT: {
    title: 'Within the approval limit',
    finding: 'Above approval limit',
    explain: 'Invoices above the approval limit need a manager.',
  },
};

export const SAMPLE_INFO: Record<string, { title: string; text: string }> = {
  '01-clean.pdf': { title: 'Clean invoice', text: 'Everything matches. Approved.' },
  '02-scan-no-number.pdf': {
    title: 'Scan, no invoice number',
    text: 'Image only. Held for a numbered copy.',
  },
  '03-duplicate.pdf': { title: 'Disguised duplicate', text: 'INV/45 repeats INV-0045. Rejected.' },
  '04-split-po.pdf': { title: 'Split PO overrun', text: 'Third part of a PO. Held for the buyer.' },
  '05-bank-change.pdf': {
    title: 'Changed bank account',
    text: 'Account differs from our records. Held as fraud risk.',
  },
  '06-extra-kaveri-grid.pdf': { title: 'Grid layout', text: 'Kaveri Packaging, table style.' },
  '07-extra-sahyadri-centered.pdf': {
    title: 'Centred layout',
    text: 'Sahyadri Tools, split GST lines.',
  },
  '08-extra-orion-boxed.pdf': { title: 'Boxed serif layout', text: 'Orion IT, over its PO.' },
  '09-extra-deccan-compact.pdf': {
    title: 'Compact layout',
    text: 'Deccan Facility Care, small print.',
  },
  '10-foreign-usd-invoice.pdf': {
    title: 'Foreign invoice, USD',
    text: 'Northwind Labs, no GSTIN, IBAN and SWIFT.',
  },
  '11-foreign-receipt-eur.pdf': {
    title: 'Foreign receipt, EUR',
    text: 'Fabrikam GmbH, European number format.',
  },
};

export const BULK_SETS = [
  {
    count: 10 as const,
    title: 'Quick mix',
    text: '10 invoices from 5 vendors. Approve, duplicate, bank change, scan, receipt, unknown vendor and more.',
  },
  {
    count: 20 as const,
    title: 'Full mix',
    text: '20 invoices from 6 vendors covering 12 kinds of outcome, including split POs and extra charges.',
  },
];
