/**
 * Inserts Indian digit grouping into a whole rupee amount.
 */
function groupIndian(rupees: number): string {
  const digits = String(rupees);
  if (digits.length <= 3) {
    return digits;
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`;
}

/**
 * Formats integer paise as rupees with the rupee sign, Indian grouping and two decimals.
 */
export function formatPaise(paise: number | null): string {
  if (paise === null) {
    return 'Not stated';
  }
  if (!Number.isSafeInteger(paise)) {
    return 'Invalid amount';
  }
  const absolute = Math.abs(paise);
  const remainder = absolute % 100;
  const rupees = (absolute - remainder) / 100;
  const sign = paise < 0 ? '-' : '';
  return `${sign}\u20B9${groupIndian(rupees)}.${String(remainder).padStart(2, '0')}`;
}

const CURRENCIES: Record<string, { exponent: number; symbol: string }> = {
  INR: { exponent: 2, symbol: '\u20B9' },
  USD: { exponent: 2, symbol: '$' },
  EUR: { exponent: 2, symbol: '\u20AC' },
  GBP: { exponent: 2, symbol: '\u00A3' },
  AED: { exponent: 2, symbol: 'AED ' },
  SAR: { exponent: 2, symbol: 'SAR ' },
  SGD: { exponent: 2, symbol: 'S$' },
  AUD: { exponent: 2, symbol: 'A$' },
  CAD: { exponent: 2, symbol: 'C$' },
  NZD: { exponent: 2, symbol: 'NZ$' },
  HKD: { exponent: 2, symbol: 'HK$' },
  CHF: { exponent: 2, symbol: 'CHF ' },
  CNY: { exponent: 2, symbol: 'CN\u00A5' },
  ZAR: { exponent: 2, symbol: 'R ' },
  JPY: { exponent: 0, symbol: '\u00A5' },
  KWD: { exponent: 3, symbol: 'KWD ' },
};

/**
 * Formats integer minor units in a currency, with its symbol: Indian grouping for the rupee and thousands grouping for the rest.
 */
export function formatMoney(minor: number | null, currency: string | null): string {
  if (minor === null) {
    return 'Not stated';
  }
  if (!Number.isSafeInteger(minor)) {
    return 'Invalid amount';
  }
  const code = currency ?? 'INR';
  const info = CURRENCIES[code];
  const exponent = info?.exponent ?? 2;
  const absolute = Math.abs(minor);
  const scale = 10 ** exponent;
  const fraction = absolute % scale;
  const units = String((absolute - fraction) / scale);
  const grouped =
    code === 'INR' || info === undefined
      ? groupIndian(Number(units))
      : units.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = exponent === 0 ? '' : `.${String(fraction).padStart(exponent, '0')}`;
  return `${minor < 0 ? '-' : ''}${info?.symbol ?? `${code} `}${grouped}${decimals}`;
}

export interface MoneyTotal {
  currency: string;
  amount: number;
}

/**
 * Writes each currency total on its own line, in the order given, or a dash when every total is zero.
 */
export function totalsLines(totals: MoneyTotal[]): string[] {
  const shown = totals.filter((total) => total.amount !== 0);
  return shown.length === 0
    ? ['-']
    : shown.map((total) => formatMoney(total.amount, total.currency));
}

/**
 * Formats an ISO timestamp for display in the local time zone.
 */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Formats a file size in KB.
 */
export function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
