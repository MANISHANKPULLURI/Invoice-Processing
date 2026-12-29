import { formatPaise } from '../utils/money';
import type { Check } from './check';
import { failResult, passResult } from './helpers';

export const invalidValueCheck: Check = {
  code: 'INVALID_VALUE',
  /**
   * Holds invoices with an impossible total, currency or future date.
   */
  run(context) {
    const { fields } = context;
    const problems: string[] = [];

    if (fields.total !== null && fields.total <= 0) {
      problems.push(`total is ${formatPaise(fields.total)}`);
    }
    if (fields.currency !== null && fields.currency.toUpperCase() !== 'INR') {
      problems.push(`currency is ${fields.currency}`);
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
        expectedValue: 'A positive total in INR with a date that is not in the future',
        nextAction: 'Ask the vendor to correct the invoice values before payment.',
      });
    }
    return passResult('INVALID_VALUE', 'Total, currency and invoice date are valid.');
  },
};
