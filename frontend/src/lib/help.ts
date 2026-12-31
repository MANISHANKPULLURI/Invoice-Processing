export interface HelpTopic {
  id: string;
  title: string;
}

export const HELP_TOPICS: HelpTopic[] = [
  { id: 'start', title: 'Start here' },
  { id: 'outcomes', title: 'Approve, hold, reject' },
  { id: 'checks', title: 'The 15 checks' },
  { id: 'edge-cases', title: 'Edge cases' },
  { id: 'result', title: 'Reading a result' },
  { id: 'terms', title: 'Terms explained' },
  { id: 'samples', title: 'Sample invoices' },
  { id: 'limits', title: 'Limits' },
];

export type CheckOutcome = 'Hold' | 'Reject' | 'Hold, fraud risk';

export const CHECK_ORDER: Array<{ code: string; outcome: CheckOutcome; then: string }> = [
  {
    code: 'DOC_RECEIPT',
    outcome: 'Reject',
    then: 'Send it to reconciliation. It must not be paid as an invoice.',
  },
  { code: 'DOC_NOT_INVOICE', outcome: 'Hold', then: 'Ask the vendor for a proper tax invoice.' },
  {
    code: 'MISSING_FIELD',
    outcome: 'Hold',
    then: 'Ask the vendor for a corrected invoice with the missing details.',
  },
  {
    code: 'TEXT_MISMATCH',
    outcome: 'Hold',
    then: 'Check the extracted values against the PDF before paying.',
  },
  { code: 'INVALID_VALUE', outcome: 'Hold', then: 'Ask the vendor to correct the values.' },
  {
    code: 'ARITHMETIC',
    outcome: 'Hold',
    then: 'Ask the vendor to correct the line items and totals. One rupee of difference is allowed.',
  },
  {
    code: 'UNKNOWN_VENDOR',
    outcome: 'Hold',
    then: 'Check the vendor list, or ask procurement to onboard the vendor.',
  },
  {
    code: 'BANK_MISMATCH',
    outcome: 'Hold, fraud risk',
    then: 'Call the vendor on the number on file. Never use a number printed on the invoice.',
  },
  {
    code: 'DUPLICATE',
    outcome: 'Reject',
    then: 'Do not pay. Reply to the vendor and point to the earlier approved invoice.',
  },
  {
    code: 'POSSIBLE_DUPLICATE',
    outcome: 'Hold',
    then: 'Check the earlier invoice before paying either one.',
  },
  {
    code: 'PO_INVALID',
    outcome: 'Hold',
    then: 'Confirm the PO with the buyer or the vendor. A likely PO is suggested when it is missing.',
  },
  {
    code: 'ITEM_MISMATCH',
    outcome: 'Hold',
    then: 'Ask the vendor to correct items, quantities, rates or tax, or have the buyer amend the PO. Earlier approved invoices on the PO count towards the quantity.',
  },
  {
    code: 'CHARGE_NOT_ALLOWED',
    outcome: 'Hold',
    then: 'Ask the vendor to remove the charge, or have the buyer amend the PO.',
  },
  {
    code: 'OVER_PO_LIMIT',
    outcome: 'Hold',
    then: 'The buyer amends the PO or disputes the excess with the vendor.',
  },
  { code: 'ABOVE_APPROVAL_LIMIT', outcome: 'Hold', then: 'Send it to a manager for approval.' },
];

export const GLOSSARY: Array<{ term: string; meaning: string }> = [
  {
    term: 'PO (purchase order)',
    meaning:
      'The order you placed with the vendor: items, quantities, rates and a total. An invoice should match it.',
  },
  {
    term: 'GSTIN',
    meaning:
      'The vendor\u2019s 15 character GST number. It is used to find the vendor in your approved list.',
  },
  { term: 'IFSC', meaning: 'The bank branch code that goes with a bank account number.' },
  {
    term: 'Paise',
    meaning:
      'One hundredth of a rupee. All amounts are kept as whole paise so there are no rounding errors, and shown in rupees.',
  },
  {
    term: 'Tolerance',
    meaning:
      'How far invoices on one PO may go over the PO total: the lower of 2 percent of the PO and \u20B91,000.00 by default.',
  },
  {
    term: 'Approval limit',
    meaning:
      'Invoices above \u20B95,00,000.00 by default need a manager. An invoice exactly at the limit passes.',
  },
  {
    term: 'Normalised invoice number',
    meaning:
      'Letters and digits compared without punctuation or leading zeros, so INV-0045 and INV/45 count as the same number.',
  },
  {
    term: 'Text layer',
    meaning:
      'Text that can be selected in a PDF. A scan has none, so the app reads its page images instead.',
  },
];

/**
 * Builds a link to a help topic that remembers the page the reader came from.
 */
export function helpHref(topic: string, from?: string | null): string {
  const query = from ? `?from=${encodeURIComponent(from)}` : '';
  return `/help${query}#${topic}`;
}

/**
 * Describes a page path in words for the "Back to" link on the help page.
 */
export function describeFrom(path: string): string | null {
  if (!path.startsWith('/') || path.startsWith('//')) {
    return null;
  }
  if (path === '/') {
    return 'Home';
  }
  if (path === '/upload') {
    return 'Upload';
  }
  if (path === '/runs') {
    return 'Runs';
  }
  if (path.startsWith('/runs/')) {
    return 'your run';
  }
  if (path.startsWith('/invoices/')) {
    return 'your invoice';
  }
  return null;
}
