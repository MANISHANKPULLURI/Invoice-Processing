/**
 * Draws the Zamp AI mark: two stacked parallelograms.
 */
export function ZampMark({ className = 'h-3 w-auto' }: { className?: string }) {
  return (
    <svg viewBox="0 0 49 40" className={className} fill="currentColor" aria-hidden="true">
      <path d="M0 16.815L9.23561 0H49L39.7644 16.815H0Z" />
      <path d="M0 39.1603L9.23561 22.3438H49L39.7644 39.1603H0Z" />
    </svg>
  );
}
