import type { CheckResult, Invoice } from './types';

export interface EmailDraft {
  to: string | null;
  subject: string;
  body: string;
}

/**
 * Lists the failed checks of an invoice.
 */
function failures(invoice: Invoice): CheckResult[] {
  return invoice.checks.filter((check) => check.status === 'FAIL');
}

/**
 * Builds the text of a reply asking the vendor to resolve the issues found.
 */
function issueLines(invoice: Invoice): string {
  const failed = failures(invoice);
  if (failed.length === 0) {
    return `- ${invoice.reason ?? 'The invoice needs manual review.'}`;
  }
  return failed.map((check) => `- ${check.message}`).join('\n');
}

/**
 * Drafts a plain email to the vendor for a held or rejected invoice.
 */
export function buildEmailDraft(invoice: Invoice): EmailDraft | null {
  if (invoice.decision === null || invoice.decision === 'APPROVE') {
    return null;
  }
  const reference = invoice.fields?.invoiceNumber ?? invoice.fileName;
  const isFraud = failures(invoice).some((check) => check.severity === 'FRAUD');
  const closing = isFraud
    ? 'Please confirm your bank details through our usual contact. We will not change payment details based on an invoice.'
    : 'Please send a corrected invoice or reply with an explanation so we can process payment.';
  const subject =
    invoice.decision === 'REJECT'
      ? `Invoice ${reference} cannot be paid`
      : `Invoice ${reference} is on hold`;
  const body = [
    `Hello ${invoice.vendorContact?.name ?? invoice.fields?.vendorName ?? 'team'},`,
    '',
    `We reviewed invoice ${reference} (file ${invoice.fileName}) and cannot pay it yet.`,
    '',
    'What we found:',
    issueLines(invoice),
    '',
    closing,
    '',
    'Regards,',
    'Accounts Payable',
  ].join('\n');
  return { to: invoice.vendorContact?.email ?? null, subject, body };
}
