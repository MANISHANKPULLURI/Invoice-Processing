import { formatMoney } from './format';
import type { CheckResult, Invoice } from './types';

export interface EmailDraft {
  to: string | null;
  subject: string;
  body: string;
  audience: 'VENDOR' | 'INTERNAL';
}

interface Issue {
  label: string;
  problem: string;
  ask: string;
}

/**
 * Lists the failed checks of an invoice.
 */
function failures(invoice: Invoice): CheckResult[] {
  return invoice.checks.filter((check) => check.status === 'FAIL');
}

/**
 * Removes internal record numbers and normalised forms that mean nothing to a vendor.
 */
function plain(text: string | null): string {
  return (text ?? '')
    .replace(/\s*\(normalised [A-Z0-9]+\)/g, '')
    .replace(/\s+on record [0-9a-f-]{8,}/gi, '')
    .replace(/,? as record [0-9a-z-]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Names the fields listed after the colon in a missing-information message.
 */
function missingList(check: CheckResult): string {
  const after = check.message.split(':').slice(1).join(':').replace(/\.$/, '').trim();
  return after === '' ? 'some required details' : after;
}

/**
 * Turns one failed check into a vendor-facing problem, the matching request, and a short label for the subject line.
 */
function issueFor(check: CheckResult, invoice: Invoice): Issue {
  const po = invoice.fields?.poNumber ?? 'the purchase order';
  const total =
    invoice.fields?.total != null
      ? formatMoney(invoice.fields.total, invoice.fields.currency)
      : null;
  switch (check.code) {
    case 'MISSING_FIELD':
      return {
        label: 'details missing',
        problem: `The invoice does not show: ${missingList(check)}.`,
        ask: `A corrected invoice that includes ${missingList(check)}.`,
      };
    case 'DUPLICATE':
      return {
        label: 'already received',
        problem: `We already hold an invoice with this number from you, which has been approved (${plain(check.expectedValue)}).`,
        ask: 'If this is a different bill, please issue it under a new invoice number.',
      };
    case 'POSSIBLE_DUPLICATE':
      return {
        label: 'please confirm it is a new bill',
        problem: `It looks very similar to another invoice of yours that we hold: ${plain(check.message)}`,
        ask: 'Please confirm that this is a separate bill, or withdraw the duplicate.',
      };
    case 'OVER_PO_LIMIT':
      return {
        label: 'above the PO balance',
        problem: `${total ?? 'This invoice'} is more than what is left on ${po}. The balance available is ${plain(check.expectedValue)}.`,
        ask: `Please confirm the PO reference, or send a revised invoice within the balance. Our buyer can also amend ${po} if the extra work was agreed.`,
      };
    case 'ITEM_MISMATCH':
      return {
        label: 'items do not match the PO',
        problem: `An item, quantity, rate or tax amount does not match ${po}. ${plain(check.message)}`,
        ask: `A revised invoice whose items, quantities, rates and tax match ${po}.`,
      };
    case 'PO_INVALID':
      return {
        label: 'PO reference needed',
        problem: `We could not match the purchase order on the invoice. ${plain(check.message)}`,
        ask: 'The correct purchase order number, quoted on the invoice.',
      };
    case 'CHARGE_NOT_ALLOWED':
      return {
        label: 'extra charges not on the PO',
        problem: `The invoice includes charges that ${po} does not cover. ${plain(check.message)}`,
        ask: 'A revised invoice without those charges, or the approval that covers them.',
      };
    case 'ARITHMETIC':
      return {
        label: 'totals do not add up',
        problem: `The amounts on the invoice do not add up. ${plain(check.message)}`,
        ask: 'A corrected invoice with consistent line totals, tax and grand total.',
      };
    case 'UNKNOWN_VENDOR':
      return {
        label: 'vendor details needed',
        problem: `We could not match the vendor name and GSTIN on the invoice to an approved vendor. ${plain(check.message)}`,
        ask: 'Your registered business name and GSTIN, so we can match them to our records.',
      };
    case 'TEXT_MISMATCH':
      return {
        label: 'unclear copy',
        problem: 'We could not confirm the key numbers by reading the PDF.',
        ask: 'A clear, text-based PDF copy of the invoice.',
      };
    case 'INVALID_VALUE':
      return {
        label: 'a value needs correcting',
        problem: plain(check.message),
        ask: 'A corrected invoice.',
      };
    case 'DOC_RECEIPT':
      return {
        label: 'this is a receipt',
        problem:
          'The document is a receipt for a payment already made, not a bill, so nothing is due.',
        ask: 'Nothing further, unless an invoice is still outstanding. In that case please send the tax invoice.',
      };
    case 'DOC_NOT_INVOICE':
      return {
        label: 'tax invoice needed',
        problem: `${plain(check.message)}`,
        ask: 'A tax invoice that we can pay against.',
      };
    default:
      return {
        label: 'action needed',
        problem: plain(check.message),
        ask: 'A corrected invoice or a reply.',
      };
  }
}

/**
 * Builds the subject line from the first problem and how many others there are.
 */
function subjectFor(invoice: Invoice, issues: Issue[], reference: string): string {
  if (invoice.decision === 'REJECT') {
    return `Invoice ${reference} cannot be paid`;
  }
  const first = issues[0]?.label ?? 'action needed';
  const more = issues.length > 1 ? ` and ${issues.length - 1} more` : '';
  return `Invoice ${reference} is on hold: ${first}${more}`;
}

/**
 * Describes the invoice in one line: date, PO and amount, when they are known.
 */
function describe(invoice: Invoice, reference: string): string {
  const fields = invoice.fields;
  const parts = [
    fields?.invoiceDate ? `dated ${fields.invoiceDate}` : null,
    fields?.poNumber ? `against ${fields.poNumber}` : null,
    fields?.total != null ? `for ${formatMoney(fields.total, fields.currency)}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? `invoice ${reference}` : `invoice ${reference}, ${parts.join(', ')}`;
}

/**
 * Drafts an internal note for a changed bank account: verify by phone first, and never contact the vendor on details taken from the invoice.
 */
function fraudDraft(invoice: Invoice, reference: string, check: CheckResult): EmailDraft {
  const vendor = invoice.vendorContact?.name ?? invoice.fields?.vendorName ?? 'the vendor';
  const phone = invoice.vendorContact?.phone ?? 'the number in the vendor master';
  const body = [
    'Hello team,',
    '',
    `Invoice ${reference} from ${vendor} shows different bank details from our vendor record. Payment is on hold until the change is verified.`,
    '',
    `On the invoice: ${check.invoiceValue ?? 'not stated'}`,
    `On file: ${check.expectedValue ?? 'not stated'}`,
    '',
    'Before anyone pays or updates the vendor record:',
    `1. Call ${vendor} on ${phone}. This is the number on file. Do not use a number or email printed on the invoice.`,
    '2. Ask them to confirm the new account number and IFSC in full.',
    '3. Record the name of the person you spoke to and the time of the call.',
    '4. Only then tick "verified by phone" on the review screen and approve with a note.',
    '',
    `Our reference: ${invoice.id.slice(0, 8)}.`,
    '',
    'Regards,',
    'Accounts Payable',
  ].join('\n');
  return {
    to: null,
    subject: `Verify bank details before paying ${vendor}, invoice ${reference}`,
    body,
    audience: 'INTERNAL',
  };
}

/**
 * Drafts the right message for a held or rejected invoice: a note to the vendor, or an internal call checklist for a bank change.
 */
export function buildEmailDraft(invoice: Invoice): EmailDraft | null {
  if (invoice.decision === null || invoice.decision === 'APPROVE') {
    return null;
  }
  const reference = invoice.fields?.invoiceNumber ?? invoice.fileName;
  const failed = failures(invoice);
  const fraud = failed.find((check) => check.severity === 'FRAUD');
  if (fraud) {
    return fraudDraft(invoice, reference, fraud);
  }
  const issues =
    failed.length > 0
      ? failed.map((check) => issueFor(check, invoice))
      : [
          {
            label: 'action needed',
            problem: invoice.reason ?? 'The invoice needs manual review.',
            ask: 'A corrected invoice or a reply.',
          },
        ];
  const unique = [...new Set(issues.map((issue) => issue.ask))];
  const rejected = invoice.decision === 'REJECT';
  const body = [
    `Hello ${invoice.vendorContact?.name ?? invoice.fields?.vendorName ?? 'team'},`,
    '',
    `Thank you for ${describe(invoice, reference)}. ${
      rejected ? 'We are unable to pay it' : 'We cannot pay it yet'
    } because:`,
    '',
    ...issues.map((issue, index) => `${index + 1}. ${issue.problem}`),
    '',
    'What we need from you:',
    ...unique.map((ask) => `- ${ask}`),
    '',
    `Please quote our reference ${invoice.id.slice(0, 8)} in your reply.`,
    '',
    'Regards,',
    'Accounts Payable',
  ].join('\n');
  return {
    to: invoice.vendorContact?.email ?? null,
    subject: subjectFor(invoice, issues, reference),
    body,
    audience: 'VENDOR',
  };
}
