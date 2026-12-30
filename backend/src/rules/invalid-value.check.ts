import { isSupportedCurrency } from '../utils/currency';
import type { Check } from './check';
import { failResult, moneyFor, passResult } from './helpers';

export const invalidValueCheck: Check = {
  code: 'INVALID_VALUE',
  /**
   * Holds invoices with an impossible total, an unsupported currency or a future date.
   */
  run(context) {
    const { fields } = context;
    const problems: string[] = [];

    if (fields.total !== null && fields.total <= 0) {
      problems.push(`total is ${moneyFor(fields)(fields.total)}`);
    }
    if (fields.currency !== null && !isSupportedCurrency(fields.currency)) {
      problems.push(`currency ${fields.currency} is not supported`);
    }
    const today = new Date().toISOString().slice(0, 10);
    if (fields.invoiceDate !== null && fields.invoiceDate > today) {
      problems.push(`invoice date ${fields.invoiceDate} is in the future`);
    }

    if (problems.length > 0) {
      return failResult({
        code: 'INVALID_VALUE',
        severity: 'HOLD',
        message: `Invalid invoice values: ${problems.join('; ')}.`,
        invoiceValue: problems.join('; '),
        expectedValue:
          'A positive total in a supported currency (INR, USD, EUR, GBP and others) with a date that is not in the future',
        nextAction: 'Ask the vendor to correct the invoice values before payment.',
      });
    }
    return passResult('INVALID_VALUE', 'Total, currency and invoice date are valid.');
  },
};
