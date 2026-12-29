import { normalizeInvoiceNumber } from '../utils/normalize';
import type { Check } from './check';
import { failResult, passResult, sameVendor, skipResult } from './helpers';

export const duplicateCheck: Check = {
  code: 'DUPLICATE',
  /**
   * Rejects an invoice whose vendor and normalised number match an approved invoice.
   */
  run(context) {
    const { fields, invoices } = context;
    if (fields.invoiceNumber === null) {
      return skipResult('DUPLICATE', 'No invoice number on this invoice to compare.');
    }
    const normalized = normalizeInvoiceNumber(fields.invoiceNumber);
    if (!normalized) {
      return skipResult('DUPLICATE', 'The invoice number has no letters or digits to compare.');
    }

    const matches = invoices
      .filter(
        (invoice) =>
          invoice.id !== context.invoiceId &&
          invoice.decision === 'APPROVE' &&
          invoice.fields !== null &&
          invoice.fields.invoiceNumber !== null &&
          sameVendor(invoice.fields, fields) &&
          normalizeInvoiceNumber(invoice.fields.invoiceNumber) === normalized,
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const earlier = matches[0];
    if (earlier?.fields?.invoiceNumber) {
      const earlierNumber = earlier.fields.invoiceNumber;
      const earlierNormalized = normalizeInvoiceNumber(earlierNumber);
      const earlierDate = earlier.fields.invoiceDate ?? earlier.createdAt.slice(0, 10);
      return failResult({
        code: 'DUPLICATE',
        severity: 'REJECT',
        message: `Invoice number ${fields.invoiceNumber} (normalised ${normalized}) matches approved invoice ${earlierNumber} (normalised ${earlierNormalized}) from ${earlier.fields.vendorName ?? 'the same vendor'}, approved on ${earlierDate} as record ${earlier.id}.`,
        invoiceValue: `${fields.invoiceNumber} (normalised ${normalized})`,
        expectedValue: `${earlierNumber} (normalised ${earlierNormalized}) on record ${earlier.id}`,
        nextAction:
          'Do not pay this invoice. Reply to the vendor and point to the earlier approved invoice.',
      });
    }

    return passResult('DUPLICATE', 'No approved invoice has the same vendor and invoice number.');
  },
};
