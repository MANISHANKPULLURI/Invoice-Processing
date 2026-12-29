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
