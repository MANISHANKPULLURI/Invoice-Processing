/**
 * Normalises an invoice number so INV-0045 and INV/45 both become INV45.
 */
export function normalizeInvoiceNumber(value: string): string {
  const groups = value.toUpperCase().match(/[A-Z]+|[0-9]+/g) ?? [];
  return groups
    .map((group) => (/^[0-9]+$/.test(group) ? group.replace(/^0+(?=\d)/, '') : group))
    .join('');
}

/**
 * Lowercases text and collapses runs of whitespace into one space.
 */
export function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Lowercases text, drops punctuation and sorts the words so word order and symbols do not matter.
 */
export function normalizeItemName(value: string): string {
  const words = value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return [...words].sort().join(' ');
}

/**
 * Uppercases a GSTIN and removes spaces.
 */
export function normalizeGstin(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '');
}

/**
 * Uppercases a PO number and removes spaces.
 */
export function normalizePoNumber(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '');
}
