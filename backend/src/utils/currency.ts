export interface CurrencyInfo {
  code: string;
  exponent: number;
  symbol: string;
}

const LIST: CurrencyInfo[] = [
  { code: 'INR', exponent: 2, symbol: '\u20B9' },
  { code: 'USD', exponent: 2, symbol: '$' },
  { code: 'EUR', exponent: 2, symbol: '\u20AC' },
  { code: 'GBP', exponent: 2, symbol: '\u00A3' },
  { code: 'AED', exponent: 2, symbol: 'AED ' },
  { code: 'SAR', exponent: 2, symbol: 'SAR ' },
  { code: 'SGD', exponent: 2, symbol: 'S$' },
  { code: 'AUD', exponent: 2, symbol: 'A$' },
  { code: 'CAD', exponent: 2, symbol: 'C$' },
  { code: 'NZD', exponent: 2, symbol: 'NZ$' },
  { code: 'HKD', exponent: 2, symbol: 'HK$' },
  { code: 'CHF', exponent: 2, symbol: 'CHF ' },
  { code: 'CNY', exponent: 2, symbol: 'CN\u00A5' },
  { code: 'ZAR', exponent: 2, symbol: 'R ' },
  { code: 'JPY', exponent: 0, symbol: '\u00A5' },
  { code: 'KWD', exponent: 3, symbol: 'KWD ' },
];

const BY_CODE = new Map(LIST.map((item) => [item.code, item]));

const ALIASES: Record<string, string> = {
  RS: 'INR',
  RUPEE: 'INR',
  RUPEES: 'INR',
  '\u20B9': 'INR',
  $: 'USD',
  US$: 'USD',
  USDOLLAR: 'USD',
  '\u20AC': 'EUR',
  '\u00A3': 'GBP',
  DIRHAM: 'AED',
  DIRHAMS: 'AED',
};

export const DEFAULT_CURRENCY = 'INR';

/**
 * Turns a printed currency into an ISO code: the rupee in any spelling, common symbols and ISO codes. Anything else stays as uppercase text so it can be refused.
 */
export function normalizeCurrency(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  const letters = trimmed.toUpperCase().replace(/[.\s]/g, '');
  return ALIASES[letters] ?? letters;
}

/**
 * Finds the currency printed in an amount, such as the symbol in "$1,200.00", or null when there is none.
 */
export function currencyInAmount(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const match =
    /^\s*(?:\(?-?\s*)?(US\$|S\$|A\$|C\$|HK\$|NZ\$|CN\u00A5|\$|\u20B9|\u20AC|\u00A3|\u00A5|Rs\.?|[A-Za-z]{3})\s*[\d(-]/.exec(
      raw,
    );
  const token = match?.[1];
  if (token === undefined) {
    return null;
  }
  const mapped: Record<string, string> = {
    S$: 'SGD',
    A$: 'AUD',
    C$: 'CAD',
    HK$: 'HKD',
    NZ$: 'NZD',
    'CN\u00A5': 'CNY',
    '\u00A5': 'JPY',
  };
  return mapped[token] ?? normalizeCurrency(token);
}

/**
 * Tells whether a currency code is one the product can read and format.
 */
export function isSupportedCurrency(code: string): boolean {
  return BY_CODE.has(code);
}

/**
 * Returns how many decimal places a currency uses, defaulting to the rupee's two.
 */
export function exponentOf(code: string | null): number {
  return BY_CODE.get(code ?? DEFAULT_CURRENCY)?.exponent ?? 2;
}

/**
 * Lists the supported ISO codes.
 */
export function supportedCurrencyCodes(): string[] {
  return LIST.map((item) => item.code);
}

/**
 * Inserts Indian digit grouping into a whole number of units.
 */
function groupIndian(units: string): string {
  if (units.length <= 3) {
    return units;
  }
  return `${units.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${units.slice(-3)}`;
}

/**
 * Inserts western digit grouping into a whole number of units.
 */
function groupWestern(units: string): string {
  return units.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Formats integer minor units in a currency with its symbol and grouping: Indian lakhs for the rupee, thousands elsewhere.
 */
export function formatMoney(minor: number, code: string | null): string {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`Money must be a whole number of minor units, got ${minor}.`);
  }
  const info = BY_CODE.get(code ?? DEFAULT_CURRENCY);
  const exponent = info?.exponent ?? 2;
  const symbol = info?.symbol ?? `${code ?? ''} `;
  const absolute = Math.abs(minor);
  const scale = 10 ** exponent;
  const fraction = absolute % scale;
  const units = String((absolute - fraction) / scale);
  const grouped =
    info?.code === 'INR' || info === undefined ? groupIndian(units) : groupWestern(units);
  const decimals = exponent === 0 ? '' : `.${String(fraction).padStart(exponent, '0')}`;
  return `${minor < 0 ? '-' : ''}${symbol}${grouped}${decimals}`;
}

/**
 * Parses a printed amount into integer minor units for a currency. It accepts Indian, western and European grouping, symbols, codes and brackets for negatives.
 */
export function parseMoney(raw: string | null, code: string | null): number | null {
  if (raw === null) {
    return null;
  }
  const exponent = exponentOf(code);
  let text = raw.trim();
  const bracketed = /^\((.*)\)$/.exec(text);
  if (bracketed?.[1]) {
    text = `-${bracketed[1].trim()}`;
  }
  const codes = `${LIST.map((item) => item.code).join('|')}|RS`;
  const prefix = new RegExp(
    `^-?\\s*(?:US\\$|S\\$|A\\$|C\\$|HK\\$|NZ\\$|CN\\u00A5|[$\\u20B9\\u20AC\\u00A3\\u00A5]|\\b(?:${codes})\\b\\.?)\\s*`,
    'i',
  );
  text = text.replace(prefix, (match) => (match.trim().startsWith('-') ? '-' : ''));
  text = text.replace(new RegExp(`\\s*\\b(?:${codes})\\b\\.?$`, 'i'), '').trim();
  const negative = text.startsWith('-');
  if (negative) {
    text = text.slice(1).trim();
  }
  const european = /^\d{1,3}(?:[.\s]\d{3})+,\d+$/.test(text) || /^\d+,\d{1,2}$/.test(text);
  const western = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text);
  const indian = /^\d{1,2}(?:,\d{2})*,\d{3}(?:\.\d+)?$/.test(text);
  const plain = /^\d+(?:\.\d+)?$/.test(text);
  if (european) {
    text = text.replace(/[.\s]/g, '').replace(',', '.');
  } else if (western || indian) {
    text = text.replace(/,/g, '');
  } else if (!plain) {
    return null;
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match?.[1]) {
    return null;
  }
  const digits = match[2] ?? '';
  if (digits.length > exponent && /[1-9]/.test(digits.slice(exponent))) {
    return null;
  }
  const whole = Number(match[1]);
  if (!Number.isSafeInteger(whole)) {
    return null;
  }
  const scale = 10 ** exponent;
  const fraction = exponent === 0 ? 0 : Number(digits.slice(0, exponent).padEnd(exponent, '0'));
  const minor = whole * scale + fraction;
  if (!Number.isSafeInteger(minor)) {
    return null;
  }
  return negative ? -minor : minor;
}
