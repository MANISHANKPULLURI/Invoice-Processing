import { normalizeInvoiceNumber } from '../utils/normalize';
import type { Check } from './check';
import { currencyOf, failResult, moneyFor, passResult, sameVendor, skipResult } from './helpers';

export const possibleDuplicateCheck: Check = {
  code: 'POSSIBLE_DUPLICATE',
  /**
   * Holds invoices that may repeat a held invoice or an earlier invoice with the same total and date.
   */
  run(context) {
    const { fields, invoices } = context;
    const normalized = fields.invoiceNumber ? normalizeInvoiceNumber(fields.invoiceNumber) : '';
    const total = fields.total;
    const date = fields.invoiceDate;
    const money = moneyFor(fields);

    if (!normalized && (total === null || date === null)) {
      return skipResult(
        'POSSIBLE_DUPLICATE',
        'No invoice number, total or date to compare with other invoices.',
      );
    }

    const candidates = invoices.filter(
      (invoice) =>
        invoice.id !== context.invoiceId &&
        (invoice.decision === 'APPROVE' || invoice.decision === 'HOLD') &&
        invoice.fields !== null,
    );

    for (const candidate of candidates) {
      const other = candidate.fields;
      if (!other || !sameVendor(other, fields)) {
        continue;
      }
      const otherNormalized = other.invoiceNumber
        ? normalizeInvoiceNumber(other.invoiceNumber)
        : '';
      const otherLabel = other.invoiceNumber ?? 'missing number';

      if (
        candidate.decision === 'HOLD' &&
        normalized &&
        otherNormalized &&
        otherNormalized === normalized
      ) {
        return failResult({
          code: 'POSSIBLE_DUPLICATE',
          severity: 'HOLD',
          message: `Invoice number ${fields.invoiceNumber ?? ''} (normalised ${normalized}) is already on hold as ${otherLabel} (record ${candidate.id}) for the same vendor.`,
          invoiceValue: `${fields.invoiceNumber ?? 'missing number'} (normalised ${normalized})`,
          expectedValue: `${otherLabel} (record ${candidate.id}) is already on hold`,
          nextAction: 'Check the earlier held invoice with the reviewer before taking any action.',
        });
      }

      const numbersDiffer = !normalized || !otherNormalized || otherNormalized !== normalized;
      if (
        total !== null &&
        date !== null &&
        other.total === total &&
        currencyOf(other) === currencyOf(fields) &&
        other.invoiceDate === date &&
        numbersDiffer
      ) {
        return failResult({
          code: 'POSSIBLE_DUPLICATE',
          severity: 'HOLD',
          message: `The same vendor, total ${money(total)} and invoice date ${date} appear on invoice ${otherLabel} (record ${candidate.id}), which is ${candidate.decision === 'APPROVE' ? 'approved' : 'on hold'}.`,
          invoiceValue: `${fields.invoiceNumber ?? 'missing number'}, ${money(total)}, ${date}`,
          expectedValue: `No other invoice with ${money(total)} on ${date}`,
          nextAction: 'Check the earlier invoice with the vendor before paying either one.',
        });
      }
    }

    return passResult(
      'POSSIBLE_DUPLICATE',
      'No held invoice or same vendor, total and date matches another invoice.',
    );
  },
};
