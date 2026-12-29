import type { CheckResult, FindingSeverity } from '../schemas/decision.schema';
import type { InvoiceFields } from '../schemas/invoice.schema';
import type { PurchaseOrder, Settings, Vendor } from '../schemas/procurement.schema';
import { normalizeGstin, normalizePoNumber, normalizeText } from '../utils/normalize';
import type { CheckContext } from './check';

export interface FailureInput {
  code: string;
  severity: FindingSeverity;
  message: string;
  invoiceValue?: string | null;
  expectedValue?: string | null;
  nextAction: string;
}

/**
 * Builds a passing check result.
 */
export function passResult(code: string, message: string): CheckResult {
  return {
    code,
    status: 'PASS',
    severity: null,
    message,
    invoiceValue: null,
    expectedValue: null,
    nextAction: null,
  };
}

/**
 * Builds a skipped check result with the reason in the message.
 */
export function skipResult(code: string, message: string): CheckResult {
  return {
    code,
    status: 'SKIPPED',
    severity: null,
    message,
    invoiceValue: null,
    expectedValue: null,
    nextAction: null,
  };
}

/**
 * Builds a failed check result carrying the finding fields.
 */
export function failResult(input: FailureInput): CheckResult {
  return {
    code: input.code,
    status: 'FAIL',
    severity: input.severity,
    message: input.message,
    invoiceValue: input.invoiceValue ?? null,
    expectedValue: input.expectedValue ?? null,
    nextAction: input.nextAction,
  };
}

/**
 * Finds an approved vendor by GSTIN.
 */
export function findVendorByGstin(vendors: Vendor[], gstin: string): Vendor | null {
  const target = normalizeGstin(gstin);
  return vendors.find((vendor) => vendor.gstin === target) ?? null;
}

/**
 * Finds an approved vendor by name.
 */
export function findVendorByName(vendors: Vendor[], name: string): Vendor | null {
  const target = normalizeText(name);
  return vendors.find((vendor) => normalizeText(vendor.name) === target) ?? null;
}

/**
 * Finds the approved vendor for an invoice using GSTIN first, then vendor name.
 */
export function findApprovedVendor(fields: InvoiceFields, vendors: Vendor[]): Vendor | null {
  const byGstin = fields.gstin ? findVendorByGstin(vendors, fields.gstin) : null;
  if (byGstin) {
    return byGstin;
  }
  return fields.vendorName ? findVendorByName(vendors, fields.vendorName) : null;
}

/**
 * Finds a purchase order by its normalised PO number.
 */
export function findPurchaseOrder(context: CheckContext, poNumber: string): PurchaseOrder | null {
  const target = normalizePoNumber(poNumber);
  return (
    context.purchaseOrders.find((order) => normalizePoNumber(order.poNumber) === target) ?? null
  );
}

/**
 * Returns the PO only when it exists and belongs to the invoice's approved vendor.
 */
export function getValidPurchaseOrder(context: CheckContext): PurchaseOrder | null {
  if (!context.fields.poNumber) {
    return null;
  }
  const order = findPurchaseOrder(context, context.fields.poNumber);
  const vendor = findApprovedVendor(context.fields, context.vendors);
  if (!order || !vendor || order.vendorId !== vendor.id) {
    return null;
  }
  return order;
}

/**
 * Computes the lower of the tolerance percentage and the tolerance cap.
 */
export function computeTolerance(poTotalPaise: number, settings: Settings): number {
  const basisPoints = Math.round(settings.tolerancePercent * 100);
  const percentAmount = Math.floor((poTotalPaise * basisPoints) / 10000);
  return Math.max(0, Math.min(percentAmount, settings.toleranceCapPaise));
}

/**
 * Sums totals of approved invoices on a PO, ignoring the invoice being checked.
 */
export function approvedTotalForPo(context: CheckContext, poNumber: string): number {
  const target = normalizePoNumber(poNumber);
  return context.invoices
    .filter(
      (invoice) =>
        invoice.id !== context.invoiceId &&
        invoice.decision === 'APPROVE' &&
        invoice.fields !== null &&
        invoice.fields.poNumber !== null &&
        normalizePoNumber(invoice.fields.poNumber) === target &&
        invoice.fields.total !== null,
    )
    .reduce((sum, invoice) => sum + (invoice.fields?.total ?? 0), 0);
}

/**
 * Checks whether two extracted invoices refer to the same vendor.
 */
export function sameVendor(a: InvoiceFields, b: InvoiceFields): boolean {
  const gstinA = a.gstin ? normalizeGstin(a.gstin) : null;
  const gstinB = b.gstin ? normalizeGstin(b.gstin) : null;
  if (gstinA && gstinB) {
    return gstinA === gstinB;
  }
  const nameA = a.vendorName ? normalizeText(a.vendorName) : null;
  const nameB = b.vendorName ? normalizeText(b.vendorName) : null;
  return nameA !== null && nameB !== null && nameA === nameB;
}
