import { formatPaise } from '../utils/money';
import type { Check } from './check';
import { failResult, passResult, skipResult } from './helpers';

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
    if (fields.total > settings.approvalLimitPaise) {
      return failResult({
        code: 'ABOVE_APPROVAL_LIMIT',
        severity: 'HOLD',
        message: `Invoice total ${formatPaise(fields.total)} is above the approval limit ${formatPaise(settings.approvalLimitPaise)}, so manager approval is required.`,
        invoiceValue: formatPaise(fields.total),
        expectedValue: formatPaise(settings.approvalLimitPaise),
        nextAction: 'Route this invoice to a manager for approval.',
      });
    }
    return passResult(
      'ABOVE_APPROVAL_LIMIT',
      `Invoice total ${formatPaise(fields.total)} is within the approval limit ${formatPaise(settings.approvalLimitPaise)}.`,
    );
  },
};
