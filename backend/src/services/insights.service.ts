import type { Invoice } from '../schemas/workflow.schema';
import { MoneyTally, compareByAmount, type MoneyTotal } from '../utils/money-totals';

export interface FindingSummary {
  code: string;
  invoices: number;
  amounts: MoneyTotal[];
}

export interface VendorRisk {
  vendor: string;
  invoices: number;
  amounts: MoneyTotal[];
}

/**
 * Tells whether an invoice is still a problem: decided and held or rejected.
 */
function isOpenProblem(invoice: Invoice): boolean {
  return (
    invoice.status === 'DECIDED' && (invoice.decision === 'HOLD' || invoice.decision === 'REJECT')
  );
}

/**
 * Counts, per rule, the held or rejected invoices that failed it and the money on them. An invoice with two problems counts under both.
 */
export function summariseFindings(invoices: Invoice[]): FindingSummary[] {
  const byCode = new Map<string, { invoices: number; tally: MoneyTally }>();
  for (const invoice of invoices.filter(isOpenProblem)) {
    const codes = new Set(
      invoice.checks.filter((check) => check.status === 'FAIL').map((check) => check.code),
    );
    for (const code of codes) {
      const entry = byCode.get(code) ?? { invoices: 0, tally: new MoneyTally() };
      entry.invoices += 1;
      entry.tally.add(invoice.fields?.currency ?? null, invoice.fields?.total ?? 0);
      byCode.set(code, entry);
    }
  }
  return [...byCode.entries()]
    .map(([code, entry]) => ({ code, invoices: entry.invoices, amounts: entry.tally.totals() }))
    .sort(
      (a, b) =>
        b.invoices - a.invoices ||
        compareByAmount(a.amounts, b.amounts) ||
        a.code.localeCompare(b.code),
    );
}

/**
 * Lists the vendors with the most held or rejected invoices, with the money on them in each currency.
 */
export function summariseVendorsAtRisk(invoices: Invoice[], limit = 5): VendorRisk[] {
  const byVendor = new Map<string, { invoices: number; tally: MoneyTally }>();
  for (const invoice of invoices.filter(isOpenProblem)) {
    const vendor = invoice.fields?.vendorName?.trim() || 'Vendor not read';
    const entry = byVendor.get(vendor) ?? { invoices: 0, tally: new MoneyTally() };
    entry.invoices += 1;
    entry.tally.add(invoice.fields?.currency ?? null, invoice.fields?.total ?? 0);
    byVendor.set(vendor, entry);
  }
  return [...byVendor.entries()]
    .map(([vendor, entry]) => ({ vendor, invoices: entry.invoices, amounts: entry.tally.totals() }))
    .sort(
      (a, b) =>
        b.invoices - a.invoices ||
        compareByAmount(a.amounts, b.amounts) ||
        a.vendor.localeCompare(b.vendor),
    )
    .slice(0, limit);
}
