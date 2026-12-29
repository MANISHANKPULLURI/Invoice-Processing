/**
 * Draws an invoice sheet with a scan line moving down it, tinted with the given colour.
 */
export function InvoiceMark({
  color,
  className = 'h-24 w-20',
}: {
  color: string;
  className?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 80" className={className}>
      <defs>
        <clipPath id="invoice-sheet">
          <path d="M10 4h32l14 14v54a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" />
        </clipPath>
      </defs>
      <path
        d="M10 4h32l14 14v54a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"
        strokeWidth="2"
        className="fill-surface stroke-slate-300"
      />
      <path d="M42 4v14h14" strokeWidth="2" className="fill-slate-100 stroke-slate-300" />
      <rect
        x="14"
        y="14"
        width="20"
        height="5"
        rx="2"
        style={{ fill: color, transition: 'fill 0.4s' }}
      />
      <rect x="14" y="26" width="36" height="3" rx="1.5" className="fill-slate-200" />
      <rect x="14" y="33" width="28" height="3" rx="1.5" className="fill-slate-200" />
      <rect x="14" y="40" width="32" height="3" rx="1.5" className="fill-slate-200" />
      <rect
        x="14"
        y="54"
        width="36"
        height="12"
        rx="3"
        style={{ fill: color, opacity: 0.16, transition: 'fill 0.4s' }}
      />
      <rect
        x="32"
        y="58"
        width="14"
        height="4"
        rx="2"
        style={{ fill: color, transition: 'fill 0.4s' }}
      />
      <g clipPath="url(#invoice-sheet)">
        <rect
          className="scan-line"
          x="6"
          y="10"
          width="50"
          height="3"
          style={{ fill: color, transition: 'fill 0.4s' }}
        />
      </g>
    </svg>
  );
}
