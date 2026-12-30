import { formatMoney } from '../utils/currency';
import type { Check } from './check';
import {
  approvedTotalForPo,
  computeTolerance,
  currencyMismatchReason,
  failResult,
  getValidPurchaseOrder,
  passResult,
  poCurrency,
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

    const mismatch = currencyMismatchReason(fields, order);
    if (mismatch !== null) {
      return skipResult('OVER_PO_LIMIT', mismatch);
    }
    const currency = poCurrency(order);
    const money = (minor: number): string => formatMoney(minor, currency);
    const tolerance = computeTolerance(order.totalPaise, settings, currency);
    const approved = approvedTotalForPo(context, order.poNumber, currency);
    const available = order.totalPaise + tolerance - approved;

    if (fields.total > available) {
      const excess = fields.total - available;
      return failResult({
        code: 'OVER_PO_LIMIT',
        severity: 'HOLD',
        message: `${order.poNumber} total is ${money(order.totalPaise)}, approved so far is ${money(approved)}, tolerance is ${money(tolerance)}, so the available limit is ${money(available)}. This invoice is ${money(fields.total)}, which is ${money(excess)} over the limit.`,
        invoiceValue: money(fields.total),
        expectedValue: money(available),
        nextAction:
          'The buyer amends the PO or disputes the excess with the vendor before payment.',
      });
    }
    return passResult(
      'OVER_PO_LIMIT',
      `Invoice total ${money(fields.total)} is within the available PO limit of ${money(available)} on ${order.poNumber}.`,
    );
  },
};
