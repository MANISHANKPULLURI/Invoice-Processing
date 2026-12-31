import type { InvoiceFields } from '../schemas/invoice.schema';
import type { PurchaseOrder } from '../schemas/procurement.schema';
import { exponentOf, formatMoney } from '../utils/currency';
import { normalizeItemName } from '../utils/normalize';
import type { Check, CheckContext } from './check';
import {
  approvedFieldsForPo,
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

/**
 * Adds up the quantity of each item already billed on approved invoices for a PO.
 */
function approvedQuantities(context: CheckContext, order: PurchaseOrder): Map<string, number> {
  const billed = new Map<string, number>();
  for (const fields of approvedFieldsForPo(context, order.poNumber, poCurrency(order))) {
    for (const line of fields.lineItems) {
      if (line.description !== null && line.quantity !== null) {
        const key = normalizeItemName(line.description);
        billed.set(key, (billed.get(key) ?? 0) + line.quantity);
      }
    }
  }
  return billed;
}

/**
 * Finds tax charged at a higher rate than the one built into the PO total.
 */
function taxProblem(fields: InvoiceFields, order: PurchaseOrder): ItemProblem | null {
  const base = order.items.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitRatePaise),
    0,
  );
  const orderTax = order.totalPaise - base;
  if (order.allowExtraCharges || base <= 0 || orderTax <= 0) {
    return null;
  }
  if (fields.tax === null || fields.subtotal === null) {
    return null;
  }
  const taxable = fields.subtotal - (fields.discount ?? 0);
  const allowed = Math.round((taxable * orderTax) / base);
  if (fields.tax <= allowed + 10 ** exponentOf(poCurrency(order))) {
    return null;
  }
  const money = (minor: number): string => formatMoney(minor, poCurrency(order));
  const rate = Number(((orderTax * 100) / base).toFixed(2));
  return {
    text: `Tax ${money(fields.tax)} is above the ${rate} percent built into ${order.poNumber}, which allows ${money(allowed)}.`,
    invoiceValue: money(fields.tax),
    expectedValue: money(allowed),
  };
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

    const lineProblems = problems.length;
    const billed = approvedQuantities(context, order);
    for (const [key, quantity] of quantityByItem) {
      const poItem = poItems.get(key);
      const earlier = billed.get(key) ?? 0;
      if (poItem && earlier + quantity > poItem.quantity) {
        problems.push({
          text: `Quantity ${quantity} for ${poItem.description}, with ${earlier} already approved, makes ${earlier + quantity}, above the PO quantity ${poItem.quantity}.`,
          invoiceValue: `${quantity}`,
          expectedValue: `${Math.max(0, poItem.quantity - earlier)}`,
        });
      }
    }
    const onlyQuantity = lineProblems === 0 && problems.length > 0;
    const tax = taxProblem(context.fields, order);
    if (tax !== null) {
      problems.push(tax);
    }

    const first = problems[0];
    if (first) {
      return failResult({
        code: 'ITEM_MISMATCH',
        severity: 'HOLD',
        message: problems.map((problem) => problem.text).join(' '),
        invoiceValue: first.invoiceValue,
        expectedValue: first.expectedValue,
        nextAction:
          onlyQuantity && tax === null
            ? 'The buyer amends the PO or disputes the excess with the vendor before payment.'
            : `Ask the vendor to correct the items, quantities, rates or tax to match ${order.poNumber}.`,
      });
    }
    return passResult('ITEM_MISMATCH', `All line items match ${order.poNumber}.`);
  },
};
