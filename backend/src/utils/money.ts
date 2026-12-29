/**
 * Formats integer paise as rupees with Indian digit grouping.
 */
export function formatPaise(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const absolute = Math.abs(amount);
  const rupees = Math.floor(absolute / 100);
  const paise = String(absolute % 100).padStart(2, '0');
  return `${sign}Rs ${groupIndian(rupees)}.${paise}`;
}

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
