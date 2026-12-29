import type { Check } from './check';
import { failResult, passResult } from './helpers';

export const docReceiptCheck: Check = {
  code: 'DOC_RECEIPT',
  /**
   * Rejects receipts because they are not payable invoices.
   */
  run(context) {
    if (context.fields.documentType === 'RECEIPT') {
      return failResult({
        code: 'DOC_RECEIPT',
        severity: 'REJECT',
        message: 'The document is a receipt, not a tax invoice.',
        invoiceValue: 'Receipt',
        expectedValue: 'Tax invoice',
        nextAction: 'Send this document to reconciliation. It must not be paid as an invoice.',
      });
    }
    return passResult('DOC_RECEIPT', 'The document is not a receipt.');
  },
};
