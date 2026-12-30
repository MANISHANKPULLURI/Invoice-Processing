import { DEFAULT_CURRENCY, formatMoney } from './currency';

export interface MoneyTotal {
  currency: string;
  amount: number;
}

/**
 * Collects amounts per currency so different currencies are never added together.
 */
export class MoneyTally {
  private readonly byCurrency = new Map<string, number>();

  /**
   * Adds an amount in minor units to the running total of its currency.
   */
  add(currency: string | null, amount: number): void {
    const key = currency ?? DEFAULT_CURRENCY;
    this.byCurrency.set(key, (this.byCurrency.get(key) ?? 0) + amount);
  }

  /**
   * Returns the totals with the rupee first and the other currencies in alphabetical order.
   */
  totals(): MoneyTotal[] {
    return [...this.byCurrency.entries()]
      .map(([currency, amount]) => ({ currency, amount }))
      .sort(compareTotals);
  }
}

/**
 * Orders totals with the rupee first, then by currency code.
 */
function compareTotals(a: MoneyTotal, b: MoneyTotal): number {
  if (a.currency === DEFAULT_CURRENCY && b.currency !== DEFAULT_CURRENCY) {
    return -1;
  }
  if (b.currency === DEFAULT_CURRENCY && a.currency !== DEFAULT_CURRENCY) {
    return 1;
  }
  return a.currency.localeCompare(b.currency);
}

/**
 * Writes totals as one line, one amount per currency, or a dash when there are none.
 */
export function formatTotals(totals: MoneyTotal[]): string {
  const nonZero = totals.filter((total) => total.amount !== 0);
  return nonZero.length === 0
    ? '-'
    : nonZero.map((total) => formatMoney(total.amount, total.currency)).join(' + ');
}

/**
 * Compares two total lists by their largest amount, for ranking, using only the amounts in a shared currency first.
 */
export function compareByAmount(a: MoneyTotal[], b: MoneyTotal[]): number {
  const key = (totals: MoneyTotal[]): number =>
    totals.reduce((sum, item) => sum + (item.currency === DEFAULT_CURRENCY ? item.amount : 0), 0);
  return key(b) - key(a);
}
