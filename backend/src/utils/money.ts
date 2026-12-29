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
 * Formats integer paise as a grouped rupee amount with exactly two decimals and no symbol.
 */
export function formatRupeeAmount(amount: number): string {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(`Money must be a whole number of paise, got ${amount}.`);
  }
  const absolute = Math.abs(amount);
  const paise = absolute % 100;
  const rupees = (absolute - paise) / 100;
  return `${groupIndian(rupees)}.${String(paise).padStart(2, '0')}`;
}

/**
 * Formats integer paise as rupees with the rupee sign and Indian digit grouping.
 */
export function formatPaise(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}\u20B9${formatRupeeAmount(amount)}`;
}
