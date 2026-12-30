import { exponentOf } from '../utils/currency';
import type { Check } from './check';
import { currencyOf, failResult, moneyFor, passResult, skipResult } from './helpers';

export const arithmeticCheck: Check = {
  code: 'ARITHMETIC',
  /**
   * Checks line items against the subtotal and the total against its components.
   */
  run(context) {
    const { fields } = context;
    const money = moneyFor(fields);
    const oneUnit = 10 ** exponentOf(currencyOf(fields));
    const problems: string[] = [];
    let expectedTotal: number | null = null;
    let itemsChecked = false;
    let totalChecked = false;

    if (fields.lineItems.length > 0 && fields.subtotal !== null) {
      const amounts = fields.lineItems.map((item) => item.amount);
      if (amounts.every((amount) => amount !== null)) {
        itemsChecked = true;
        const itemsSum = amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);
        if (Math.abs(itemsSum - fields.subtotal) > oneUnit) {
          problems.push(
            `Line items add up to ${money(itemsSum)} but the subtotal says ${money(fields.subtotal)}.`,
          );
        }
      }
    }

    if (fields.subtotal !== null && fields.total !== null) {
      totalChecked = true;
      expectedTotal =
        fields.subtotal +
        (fields.delivery ?? 0) +
        (fields.packing ?? 0) +
        (fields.otherCharges ?? 0) -
        (fields.discount ?? 0) +
        (fields.tax ?? 0);
      if (Math.abs(expectedTotal - fields.total) > oneUnit) {
        problems.push(
          `Subtotal plus charges and tax comes to ${money(expectedTotal)} but the total says ${money(fields.total)}.`,
        );
      }
    }

    if (problems.length > 0) {
      return failResult({
        code: 'ARITHMETIC',
        severity: 'HOLD',
        message: `The invoice totals do not agree: ${problems.join(' ')}`,
        invoiceValue: fields.total !== null ? money(fields.total) : null,
        expectedValue: expectedTotal !== null ? money(expectedTotal) : null,
        nextAction: 'Ask the vendor to correct the line items and totals.',
      });
    }
    if (itemsChecked || totalChecked) {
      return passResult(
        'ARITHMETIC',
        'Line items, subtotal and total agree within one unit of the currency.',
      );
    }
    return skipResult('ARITHMETIC', 'Not enough figures on the invoice to check the arithmetic.');
  },
};
