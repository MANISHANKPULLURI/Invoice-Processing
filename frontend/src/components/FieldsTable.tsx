import { formatMoney } from '../lib/format';
import { FIELD_LABELS, MONEY_KEYS } from '../lib/labels';
import type { Invoice, InvoiceFields } from '../lib/types';

/**
 * Formats one extracted field value for display.
 */
function displayValue(fields: InvoiceFields, key: string): string {
  const value = (fields as unknown as Record<string, unknown>)[key];
  if (value === null || value === undefined) {
    return 'Not on the document';
  }
  if (MONEY_KEYS.has(key) && typeof value === 'number') {
    return formatMoney(value, fields.currency);
  }
  return String(value);
}

/**
 * Shows extracted fields with the exact words read from the document.
 */
export function FieldsTable({ invoice }: { invoice: Invoice }) {
  if (invoice.fields === null) {
    return <p className="text-sm text-slate-500">No fields were extracted from this file.</p>;
  }
  const fields = invoice.fields;
  const evidence = invoice.evidence ?? {};
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2">
                Field
              </th>
              <th scope="col" className="px-3 py-2">
                Value
              </th>
              <th scope="col" className="px-3 py-2">
                Words read from the document
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {FIELD_LABELS.map(({ key, label }) => (
              <tr key={key}>
                <th scope="row" className="px-3 py-2 font-medium text-slate-700">
                  {label}
                </th>
                <td className="px-3 py-2 text-slate-900">{displayValue(fields, key)}</td>
                <td className="px-3 py-2 text-slate-600 italic">{evidence[key] ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fields.lineItems.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-surface">
          <table className="w-full text-left text-sm">
            <caption className="px-3 py-2 text-left text-xs font-semibold text-slate-600">
              Line items
            </caption>
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2">
                  Description
                </th>
                <th scope="col" className="px-3 py-2">
                  Quantity
                </th>
                <th scope="col" className="px-3 py-2">
                  Unit rate
                </th>
                <th scope="col" className="px-3 py-2">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fields.lineItems.map((item, index) => (
                <tr key={`${item.description ?? 'item'}-${index}`}>
                  <td className="px-3 py-2">{item.description ?? '-'}</td>
                  <td className="px-3 py-2">{item.quantity ?? '-'}</td>
                  <td className="px-3 py-2">{formatMoney(item.unitRate, fields.currency)}</td>
                  <td className="px-3 py-2">{formatMoney(item.amount, fields.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
