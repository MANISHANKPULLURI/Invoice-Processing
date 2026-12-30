import type { InvoiceFields } from '../schemas/invoice.schema';
import type { PurchaseOrder, Vendor } from '../schemas/procurement.schema';
import { formatMoney } from '../utils/currency';
import { normalizeText } from '../utils/normalize';
import type { Check, CheckContext } from './check';
import {
  currencyOf,
  failResult,
  findApprovedVendor,
  findPurchaseOrder,
  passResult,
  poCurrency,
} from './helpers';

/**
 * Suggests the most likely PO for the invoice vendor when the PO number is missing.
 */
function suggestLikelyPo(
  fields: InvoiceFields,
  vendor: Vendor | null,
  purchaseOrders: PurchaseOrder[],
): PurchaseOrder | null {
  if (!vendor) {
    return null;
  }
  const descriptions = new Set(
    fields.lineItems
      .map((item) => item.description)
      .filter((description): description is string => description !== null)
      .map(normalizeText),
  );
  const candidates = purchaseOrders.filter((order) => order.vendorId === vendor.id);
  const scored = candidates.map((order) => {
    const itemMatch = order.items.some((item) => descriptions.has(normalizeText(item.description)));
    const comparable = poCurrency(order) === currencyOf(fields) && fields.total !== null;
    const coversTotal = comparable && order.totalPaise >= (fields.total ?? 0);
    const gap = comparable ? Math.abs(order.totalPaise - (fields.total ?? 0)) : order.totalPaise;
    return { order, score: (itemMatch ? 2 : 0) + (coversTotal ? 1 : 0), gap };
  });
  scored.sort(
    (a, b) =>
      b.score - a.score || a.gap - b.gap || a.order.poNumber.localeCompare(b.order.poNumber),
  );
  return scored[0]?.order ?? null;
}

/**
 * Builds the failure for an unknown PO number.
 */
function unknownPoResult(code: string, poNumber: string) {
  return failResult({
    code,
    severity: 'HOLD',
    message: `PO ${poNumber} is not in the purchase order list.`,
    invoiceValue: poNumber,
    expectedValue: 'A known purchase order',
    nextAction: 'Check the PO number with the buyer or the vendor.',
  });
}

export const poInvalidCheck: Check = {
  code: 'PO_INVALID',
  /**
   * Holds invoices without a PO, with an unknown PO, or with another vendor's PO.
   */
  run(context: CheckContext) {
    const { fields, vendors, purchaseOrders } = context;
    const vendor = findApprovedVendor(fields, vendors);

    if (fields.poNumber === null) {
      const suggestion = suggestLikelyPo(fields, vendor, purchaseOrders);
      if (suggestion) {
        return failResult({
          code: 'PO_INVALID',
          severity: 'HOLD',
          message: `PO number is missing. Likely PO: ${suggestion.poNumber} (${vendor?.name ?? 'same vendor'}, ${formatMoney(suggestion.totalPaise, poCurrency(suggestion))}).`,
          invoiceValue: 'PO not stated',
          expectedValue: suggestion.poNumber,
          nextAction: `Confirm with the buyer whether ${suggestion.poNumber} is the correct PO before paying.`,
        });
      }
      return failResult({
        code: 'PO_INVALID',
        severity: 'HOLD',
        message: 'PO number is missing and no likely PO was found for this vendor.',
        invoiceValue: 'PO not stated',
        expectedValue: 'A purchase order number',
        nextAction: 'Ask the vendor or the buyer for the PO number.',
      });
    }

    const order = findPurchaseOrder(context, fields.poNumber);
    if (!order) {
      return unknownPoResult('PO_INVALID', fields.poNumber);
    }
    if (!vendor) {
      return failResult({
        code: 'PO_INVALID',
        severity: 'HOLD',
        message: `PO ${order.poNumber} cannot be matched because the vendor is not approved.`,
        invoiceValue: fields.poNumber,
        expectedValue: `A PO issued to an approved vendor`,
        nextAction: 'Confirm the vendor and the PO with procurement.',
      });
    }
    if (order.vendorId !== vendor.id) {
      const owner = vendors.find((candidate) => candidate.id === order.vendorId);
      const ownerName = owner?.name ?? order.vendorId;
      return failResult({
        code: 'PO_INVALID',
        severity: 'HOLD',
        message: `PO ${order.poNumber} belongs to ${ownerName}, not ${vendor.name}.`,
        invoiceValue: `${order.poNumber} on an invoice from ${vendor.name}`,
        expectedValue: `${order.poNumber} for ${ownerName}`,
        nextAction: 'Ask the vendor to quote the PO issued to them or check the PO number.',
      });
    }
    return passResult('PO_INVALID', `PO ${order.poNumber} is valid for ${vendor.name}.`);
  },
};
