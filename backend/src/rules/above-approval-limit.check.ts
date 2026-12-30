import { formatMoney } from '../utils/currency';
import type { Check } from './check';
import { currencyOf, failResult, moneyFor, passResult, skipResult } from './helpers';

export const aboveApprovalLimitCheck: Check = {
  code: 'ABOVE_APPROVAL_LIMIT',
  /**
   * Holds invoices above the approval limit for a manager.
   */
  run(context) {
    const { fields, settings } = context;
    if (fields.total === null) {
      return skipResult(
        'ABOVE_APPROVAL_LIMIT',
        'No invoice total to compare with the approval limit.',
      );
    }
    if (currencyOf(fields) !== 'INR') {
      return skipResult(
        'ABOVE_APPROVAL_LIMIT',
        `The approval limit is set in rupees and the invoice is in ${currencyOf(fields)}. No exchange rate is configured, so a person must confirm the amount.`,
      );
    }
    const money = moneyFor(fields);
    const limit = formatMoney(settings.approvalLimitPaise, 'INR');
    if (fields.total > settings.approvalLimitPaise) {
      return failResult({
        code: 'ABOVE_APPROVAL_LIMIT',
        severity: 'HOLD',
        message: `Invoice total ${money(fields.total)} is above the approval limit ${limit}, so manager approval is required.`,
        invoiceValue: money(fields.total),
        expectedValue: limit,
        nextAction: 'Route this invoice to a manager for approval.',
      });
    }
    return passResult(
      'ABOVE_APPROVAL_LIMIT',
      `Invoice total ${money(fields.total)} is within the approval limit ${limit}.`,
    );
  },
};
