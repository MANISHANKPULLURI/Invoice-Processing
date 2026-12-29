import type { DocumentType } from '../schemas/invoice.schema';
import type { Check } from './check';
import { failResult, passResult } from './helpers';

const nonInvoiceLabels: Partial<Record<DocumentType, string>> = {
  PROFORMA: 'proforma',
  CREDIT_NOTE: 'credit note',
  OTHER: 'non-invoice document',
};

export const docNotInvoiceCheck: Check = {
  code: 'DOC_NOT_INVOICE',
  /**
   * Holds documents that are not tax invoices.
   */
  run(context) {
    const label = nonInvoiceLabels[context.fields.documentType];
    if (label) {
      return failResult({
        code: 'DOC_NOT_INVOICE',
        severity: 'HOLD',
        message: `The document is a ${label}, not a tax invoice.`,
        invoiceValue: label,
        expectedValue: 'Tax invoice',
        nextAction: 'Ask the vendor for a proper tax invoice before any payment.',
      });
    }
    return passResult('DOC_NOT_INVOICE', 'The document is a tax invoice.');
  },
};
