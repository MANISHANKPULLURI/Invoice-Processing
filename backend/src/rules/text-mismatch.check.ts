import { exponentOf } from '../utils/currency';
import { normalizeInvoiceNumber } from '../utils/normalize';
import type { Check } from './check';
import { currencyOf, failResult, moneyFor, passResult, skipResult } from './helpers';

/**
 * Checks whether an invoice number appears in the PDF text layer.
 */
function textHasInvoiceNumber(text: string, invoiceNumber: string): boolean {
  const target = normalizeInvoiceNumber(invoiceNumber);
  if (!target) {
    return false;
  }
  const exact = invoiceNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const tokens = text.match(/[A-Za-z0-9]+/g) ?? [];
  for (let start = 0; start < tokens.length; start += 1) {
    for (let length = 1; length <= 4 && start + length <= tokens.length; length += 1) {
      const candidate = tokens.slice(start, start + length).join('');
      if (normalizeInvoiceNumber(candidate) === target || candidate.toUpperCase() === exact) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether an amount in minor units appears in the PDF text layer, written with western, Indian or European separators.
 */
function textHasAmount(text: string, amount: number, exponent: number): boolean {
  const absolute = Math.abs(amount);
  const scale = 10 ** exponent;
  const fraction = absolute % scale;
  const units = (absolute - fraction) / scale;
  const decimal =
    exponent === 0 ? String(units) : `${units}.${String(fraction).padStart(exponent, '0')}`;
  const candidates = fraction === 0 && exponent > 0 ? [String(units), decimal] : [decimal];
  const western = text.replace(/,/g, '');
  const european = text.replace(/\./g, '').replace(/,/g, '.');
  return candidates.some((candidate) => {
    const escaped = candidate.replace(/\./g, '\\.');
    const pattern = new RegExp(`(?<![0-9.])${escaped}(?![0-9])`);
    return pattern.test(western) || pattern.test(european);
  });
}

/**
 * Checks whether a bank account number appears in the PDF text layer.
 */
function textHasAccount(text: string, bankAccount: string): boolean {
  return text.replace(/\s+/g, '').includes(bankAccount);
}

export const textMismatchCheck: Check = {
  code: 'TEXT_MISMATCH',
  /**
   * Holds invoices whose extracted values are not found in the PDF text layer.
   */
  run(context) {
    const { fields } = context;
    if (!context.hasTextLayer) {
      return skipResult(
        'TEXT_MISMATCH',
        'The PDF has no text layer, so extracted values cannot be checked against its text.',
      );
    }
    const text = context.textLayer;
    const money = moneyFor(fields);
    const exponent = exponentOf(currencyOf(fields));
    if (!text || text.trim() === '') {
      return skipResult('TEXT_MISMATCH', 'The PDF text layer was empty.');
    }

    const missing: string[] = [];
    if (fields.invoiceNumber !== null && !textHasInvoiceNumber(text, fields.invoiceNumber)) {
      missing.push(`invoice number ${fields.invoiceNumber}`);
    }
    if (fields.total !== null && !textHasAmount(text, fields.total, exponent)) {
      missing.push(`total ${money(fields.total)}`);
    }
    if (fields.bankAccount !== null && !textHasAccount(text, fields.bankAccount)) {
      missing.push(`bank account ${fields.bankAccount}`);
    }

    if (missing.length > 0) {
      return failResult({
        code: 'TEXT_MISMATCH',
        severity: 'HOLD',
        message: `Not found in the PDF text layer: ${missing.join(', ')}.`,
        invoiceValue: missing.join('; '),
        expectedValue: 'The same values readable in the PDF text layer',
        nextAction: 'Check the extracted values against the PDF before paying.',
      });
    }
    if (fields.invoiceNumber === null && fields.total === null && fields.bankAccount === null) {
      return skipResult(
        'TEXT_MISMATCH',
        'Invoice number, total and bank account are all missing, so there is nothing to compare.',
      );
    }
    return passResult(
      'TEXT_MISMATCH',
      'Invoice number, total and bank account appear in the PDF text layer.',
    );
  },
};
