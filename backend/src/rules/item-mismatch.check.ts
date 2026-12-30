import { formatMoney } from '../utils/currency';
import { normalizeItemName } from '../utils/normalize';
import type { Check } from './check';
import {
  currencyMismatchReason,
  failResult,
  getValidPurchaseOrder,
  passResult,
  poCurrency,
  skipResult,
} from './helpers';

interface ItemProblem {
  text: string;
  invoiceValue: string;
  expectedValue: string;
}

export const itemMismatchCheck: Check = {
  code: 'ITEM_MISMATCH',
  /**
   * Holds invoices with items, quantities or rates beyond the purchase order.
   */
  run(context) {
    const order = getValidPurchaseOrder(context);
    if (order === null) {
      return skipResult(
        'ITEM_MISMATCH',
        'No valid PO for this vendor, so items cannot be compared.',
      );
    }
    if (context.fields.lineItems.length === 0) {
      return skipResult('ITEM_MISMATCH', 'The invoice has no line items to compare with the PO.');
    }
    const mismatch = currencyMismatchReason(context.fields, order);
    if (mismatch !== null) {
      return skipResult('ITEM_MISMATCH', mismatch);
    }
    const money = (minor: number): string => formatMoney(minor, poCurrency(order));

    const poItems = new Map(order.items.map((item) => [normalizeItemName(item.description), item]));
    const quantityByItem = new Map<string, number>();
    const problems: ItemProblem[] = [];

    for (const line of context.fields.lineItems) {
      if (line.description === null || line.description.trim() === '') {
        problems.push({
          text: 'A line item has no description.',
          invoiceValue: 'Missing description',
          expectedValue: `An item on ${order.poNumber}`,
        });
        continue;
      }
      const key = normalizeItemName(line.description);
      const poItem = poItems.get(key);
      if (!poItem) {
        problems.push({
          text: `Item "${line.description}" is not on ${order.poNumber}.`,
          invoiceValue: line.description,
          expectedValue: order.items.map((item) => item.description).join(', '),
        });
        continue;
      }
      if (line.quantity === null) {
        problems.push({
          text: `Quantity for ${poItem.description} is missing.`,
          invoiceValue: 'Not stated',
          expectedValue: `${poItem.quantity}`,
        });
      } else {
        quantityByItem.set(key, (quantityByItem.get(key) ?? 0) + line.quantity);
      }
      if (line.unitRate === null) {
        problems.push({
          text: `Unit rate for ${poItem.description} is missing.`,
          invoiceValue: 'Not stated',
          expectedValue: money(poItem.unitRatePaise),
        });
      } else if (line.unitRate > poItem.unitRatePaise) {
        problems.push({
          text: `Unit rate ${money(line.unitRate)} for ${poItem.description} is above the PO rate ${money(poItem.unitRatePaise)}.`,
          invoiceValue: money(line.unitRate),
          expectedValue: money(poItem.unitRatePaise),
        });
      }
    }

    for (const [key, quantity] of quantityByItem) {
      const poItem = poItems.get(key);
      if (poItem && quantity > poItem.quantity) {
        problems.push({
          text: `Total quantity ${quantity} for ${poItem.description} is above the PO quantity ${poItem.quantity}.`,
          invoiceValue: `${quantity}`,
          expectedValue: `${poItem.quantity}`,
        });
      }
    }

    const first = problems[0];
    if (first) {
      return failResult({
        code: 'ITEM_MISMATCH',
        severity: 'HOLD',
        message: problems.map((problem) => problem.text).join(' '),
        invoiceValue: first.invoiceValue,
        expectedValue: first.expectedValue,
        nextAction: `Ask the vendor to correct the items, quantities or rates to match ${order.poNumber}.`,
      });
    }
    return passResult('ITEM_MISMATCH', `All line items match ${order.poNumber}.`);
  },
};
