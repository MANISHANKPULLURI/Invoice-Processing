import {
  invoiceFieldsSchema,
  type Evidence,
  type InvoiceFields,
  type LineItem,
  type RawInvoiceFields,
  type RawLineItem,
} from '../schemas/invoice.schema';

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const KNOWN_EVIDENCE_KEYS = new Set([
  'documentType',
  'vendorName',
  'gstin',
  'invoiceNumber',
  'invoiceDate',
  'poNumber',
  'lineItems',
  'subtotal',
  'delivery',
  'packing',
  'otherCharges',
  'discount',
  'tax',
  'total',
  'currency',
  'bankAccount',
  'ifsc',
]);

/**
 * Builds an ISO date from numeric parts, returning null for impossible dates.
 */
function buildIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Trims text and turns an empty string into null.
 */
function cleanString(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Parses an amount printed in rupees into integer paise, accepting Indian grouping.
 */
export function parseMoneyToPaise(raw: string | null): number | null {
  if (raw === null) {
    return null;
  }
  let text = raw.trim();
  const parenthesised = /^\((.*)\)$/.exec(text);
  if (parenthesised?.[1]) {
    text = `-${parenthesised[1].trim()}`;
  }
  const prefixMatch = /^(?:rs\.?|inr|\u20b9)\s*/i.exec(text);
  if (prefixMatch) {
    text = text.slice(prefixMatch[0].length).trim();
  }
  const suffixMatch = /\s*(?:rs\.?|inr)$/i.exec(text);
  if (suffixMatch) {
    text = text.slice(0, text.length - suffixMatch[0].length).trim();
  }
  const negative = text.startsWith('-');
  if (negative) {
    text = text.slice(1).trim();
  }
  text = text.replace(/[,\s]/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match?.[1]) {
    return null;
  }
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(whole)) {
    return null;
  }
  const paise = whole * 100 + fraction;
  return negative ? -paise : paise;
}

/**
 * Parses a printed quantity into a number.
 */
export function parseQuantity(raw: string | null): number | null {
  if (raw === null) {
    return null;
  }
  const text = raw.trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(text)) {
    return null;
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/**
 * Parses common Indian invoice date formats into an ISO date, reading slashes day first.
 */
export function parseInvoiceDate(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const text = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso?.[1] && iso[2] && iso[3]) {
    return buildIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  const numeric = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(text);
  if (numeric?.[1] && numeric[2] && numeric[3]) {
    return buildIsoDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
  }
  const textual = /^(\d{1,2})[\s-]+([A-Za-z]+)[\s,.-]+(\d{4})$/.exec(text);
  if (textual?.[1] && textual[2] && textual[3]) {
    const month = MONTHS[textual[2].toLowerCase()];
    if (month === undefined) {
      return null;
    }
    return buildIsoDate(Number(textual[3]), month, Number(textual[1]));
  }
  return null;
}

/**
 * Cleans a GSTIN by uppercasing and removing spaces, returning null when it is not valid.
 */
export function cleanGstin(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const value = raw.toUpperCase().replace(/\s+/g, '');
  return GSTIN_PATTERN.test(value) ? value : null;
}

/**
 * Cleans an IFSC by uppercasing and removing spaces, returning null when it is not valid.
 */
export function cleanIfsc(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const value = raw.toUpperCase().replace(/\s+/g, '');
  return IFSC_PATTERN.test(value) ? value : null;
}

const RUPEE_NAMES = new Set(['INR', 'RS', 'RUPEE', 'RUPEES', '\u20B9']);

/**
 * Cleans a currency: every common way of writing the rupee becomes INR, other codes are only uppercased.
 */
function cleanCurrency(raw: string | null): string | null {
  const text = cleanString(raw);
  if (text === null) {
    return null;
  }
  const letters = text.toUpperCase().replace(/[.\s]/g, '');
  return RUPEE_NAMES.has(letters) ? 'INR' : text.toUpperCase();
}

/**
 * Cleans a bank account number by removing spaces.
 */
function cleanBankAccount(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const value = raw.replace(/\s+/g, '');
  return value === '' ? null : value;
}

/**
 * Cleans one raw line item into parsed integers and text.
 */
function cleanLineItem(raw: RawLineItem): LineItem {
  return {
    description: cleanString(raw.description),
    quantity: parseQuantity(raw.quantity),
    unitRate: parseMoneyToPaise(raw.unitRate),
    amount: parseMoneyToPaise(raw.amount),
  };
}

/**
 * Keeps only evidence for fields that the AI reported as present.
 */
function cleanEvidence(
  raw: RawInvoiceFields,
  rawEvidence: Record<string, string | null>,
): Evidence {
  const rawScalars: Record<string, string | null> = {
    documentType: raw.documentType,
    vendorName: raw.vendorName,
    gstin: raw.gstin,
    invoiceNumber: raw.invoiceNumber,
    invoiceDate: raw.invoiceDate,
    poNumber: raw.poNumber,
    lineItems: raw.lineItems.length > 0 ? 'present' : null,
    subtotal: raw.subtotal,
    delivery: raw.delivery,
    packing: raw.packing,
    otherCharges: raw.otherCharges,
    discount: raw.discount,
    tax: raw.tax,
    total: raw.total,
    currency: raw.currency,
    bankAccount: raw.bankAccount,
    ifsc: raw.ifsc,
  };
  const evidence: Evidence = {};
  for (const [key, value] of Object.entries(rawEvidence)) {
    if (!KNOWN_EVIDENCE_KEYS.has(key) || value === null || value.trim() === '') {
      continue;
    }
    if (rawScalars[key] === null || rawScalars[key] === undefined) {
      continue;
    }
    evidence[key] = value.trim();
  }
  return evidence;
}

/**
 * Turns raw AI strings into cleaned invoice fields and keeps the source evidence.
 */
export function cleanExtraction(
  raw: RawInvoiceFields,
  rawEvidence: Record<string, string | null>,
): { fields: InvoiceFields; evidence: Evidence } {
  const fields = invoiceFieldsSchema.parse({
    documentType: raw.documentType,
    vendorName: cleanString(raw.vendorName),
    gstin: cleanGstin(raw.gstin),
    invoiceNumber: cleanString(raw.invoiceNumber),
    invoiceDate: parseInvoiceDate(raw.invoiceDate),
    poNumber: cleanString(raw.poNumber),
    lineItems: raw.lineItems.map(cleanLineItem),
    subtotal: parseMoneyToPaise(raw.subtotal),
    delivery: parseMoneyToPaise(raw.delivery),
    packing: parseMoneyToPaise(raw.packing),
    otherCharges: parseMoneyToPaise(raw.otherCharges),
    discount: parseMoneyToPaise(raw.discount),
    tax: parseMoneyToPaise(raw.tax),
    total: parseMoneyToPaise(raw.total),
    currency: cleanCurrency(raw.currency),
    bankAccount: cleanBankAccount(raw.bankAccount),
    ifsc: cleanIfsc(raw.ifsc),
  });
  return { fields, evidence: cleanEvidence(raw, rawEvidence) };
}
