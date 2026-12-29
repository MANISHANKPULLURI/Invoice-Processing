import { formatPaise } from '../utils/money';
import type { Check } from './check';
import {
  approvedTotalForPo,
  computeTolerance,
  failResult,
  getValidPurchaseOrder,
  passResult,
  skipResult,
} from './helpers';

export const overPoLimitCheck: Check = {
  code: 'OVER_PO_LIMIT',
  /**
   * Holds invoices that exceed the PO total plus tolerance minus approved invoices.
   */
  run(context) {
    const { fields, settings } = context;
    const order = getValidPurchaseOrder(context);
    if (order === null) {
      return skipResult('OVER_PO_LIMIT', 'No valid PO, so the PO limit cannot be checked.');
    }
    if (fields.total === null) {
      return skipResult('OVER_PO_LIMIT', 'No invoice total to compare with the PO limit.');
    }

    const tolerance = computeTolerance(order.totalPaise, settings);
    const approved = approvedTotalForPo(context, order.poNumber);
    const available = order.totalPaise + tolerance - approved;

    if (fields.total > available) {
      const excess = fields.total - available;
      return failResult({
        code: 'OVER_PO_LIMIT',
        severity: 'HOLD',
        message: `${order.poNumber} total is ${formatPaise(order.totalPaise)}, approved so far is ${formatPaise(approved)}, tolerance is ${formatPaise(tolerance)}, so the available limit is ${formatPaise(available)}. This invoice is ${formatPaise(fields.total)}, which is ${formatPaise(excess)} over the limit.`,
        invoiceValue: formatPaise(fields.total),
        expectedValue: formatPaise(available),
        nextAction:
          'The buyer amends the PO or disputes the excess with the vendor before payment.',
      });
    }
    return passResult(
      'OVER_PO_LIMIT',
      `Invoice total ${formatPaise(fields.total)} is within the available PO limit of ${formatPaise(available)} on ${order.poNumber}.`,
    );
  },
};
