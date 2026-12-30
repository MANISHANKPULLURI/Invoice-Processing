import type { InvoiceFields } from '../schemas/invoice.schema';
import type { Check } from './check';
import { currencyOf, failResult, passResult } from './helpers';

type RequiredField =
  'invoiceNumber' | 'invoiceDate' | 'vendorName' | 'total' | 'bankAccount' | 'ifsc';

const requiredFields: Array<{ key: RequiredField; label: string }> = [
  { key: 'invoiceNumber', label: 'invoice number' },
  { key: 'invoiceDate', label: 'invoice date' },
  { key: 'vendorName', label: 'vendor name' },
  { key: 'total', label: 'total' },
  { key: 'bankAccount', label: 'bank account' },
  { key: 'ifsc', label: 'IFSC' },
];

/**
 * Lists the labels of required fields that are missing. An IFSC is only needed on rupee invoices, since foreign banks use other routing codes.
 */
function missingLabels(fields: InvoiceFields): string[] {
  const rupees = currencyOf(fields) === 'INR';
  return requiredFields
    .filter(({ key }) => (key === 'ifsc' && !rupees ? false : fields[key] === null))
    .map(({ label }) => label);
}

export const missingFieldCheck: Check = {
  code: 'MISSING_FIELD',
  /**
   * Holds invoices that miss a critical field.
   */
  run(context) {
    const missing = missingLabels(context.fields);
    if (missing.length > 0) {
      return failResult({
        code: 'MISSING_FIELD',
        severity: 'HOLD',
        message: `Missing required information: ${missing.join(', ')}.`,
        invoiceValue: `Not stated: ${missing.join(', ')}`,
        expectedValue: missing.join(', '),
        nextAction: `Ask the vendor to send a corrected invoice that includes the ${missing.join(', ')}.`,
      });
    }
    return passResult('MISSING_FIELD', 'All required fields are present.');
  },
};
