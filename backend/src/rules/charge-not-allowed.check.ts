import { formatPaise } from '../utils/money';
import type { Check } from './check';
import { failResult, getValidPurchaseOrder, passResult, skipResult } from './helpers';

export const chargeNotAllowedCheck: Check = {
  code: 'CHARGE_NOT_ALLOWED',
  /**
   * Holds invoices that add a charge the purchase order does not allow.
   */
  run(context) {
    const { fields } = context;
    const order = getValidPurchaseOrder(context);
    if (order === null) {
      return skipResult('CHARGE_NOT_ALLOWED', 'No valid PO, so allowed charges cannot be checked.');
    }
    if (order.allowExtraCharges) {
      return passResult('CHARGE_NOT_ALLOWED', `${order.poNumber} allows extra charges.`);
    }

    const charges: Array<[string, number | null]> = [
      ['delivery', fields.delivery],
      ['packing', fields.packing],
      ['other charges', fields.otherCharges],
    ];
    const charged = charges.filter(
      (entry): entry is [string, number] => entry[1] !== null && entry[1] > 0,
    );

    if (charged.length > 0) {
      const shown = charged.map(([label, amount]) => `${label} ${formatPaise(amount)}`);
      return failResult({
        code: 'CHARGE_NOT_ALLOWED',
        severity: 'HOLD',
        message: `PO ${order.poNumber} does not allow extra charges, but the invoice adds ${shown.join(', ')}.`,
        invoiceValue: shown.join(', '),
        expectedValue: `No delivery, packing or other charges on ${order.poNumber}`,
        nextAction: 'Ask the vendor to remove the charge or have the buyer amend the PO.',
      });
    }
    return passResult('CHARGE_NOT_ALLOWED', `No disallowed charges on ${order.poNumber}.`);
  },
};
