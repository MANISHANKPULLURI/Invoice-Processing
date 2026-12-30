import Link from 'next/link';
import { Icon } from './Icon';

export interface NavTarget {
  href: string;
  label: string;
  hint?: string;
}

/**
 * Shows Previous and Next links so each page leads to the one before and after it.
 */
export function PageNav({
  prev,
  next,
  middle,
  panelColumns,
}: {
  prev?: NavTarget | null;
  next?: NavTarget | null;
  middle?: NavTarget | null;
  panelColumns?: string;
}) {
  const previous = prev ? (
    <Link href={prev.href} title={prev.hint} className="btn btn-secondary min-w-0">
      <Icon name="arrow-left" className="h-4 w-4 shrink-0" />
      <span className="sr-only">Previous </span>
      <span className="truncate">{prev.label}</span>
    </Link>
  ) : (
    <span />
  );
  const centre = middle ? (
    <Link href={middle.href} title={middle.hint} className="btn btn-secondary min-w-0">
      <span className="truncate">{middle.label}</span>
    </Link>
  ) : null;
  const forward = next ? (
    <Link href={next.href} title={next.hint} className="btn btn-primary min-w-0">
      <span className="sr-only">Next </span>
      <span className="truncate">{next.label}</span>
      <Icon name="arrow-right" className="h-4 w-4 shrink-0" />
    </Link>
  ) : (
    <span />
  );
  if (panelColumns) {
    return (
      <nav
        aria-label="Page navigation"
        className={`grid shrink-0 items-center gap-x-5 gap-y-3 pt-1 ${panelColumns}`}
      >
        {previous}
        <div className="flex items-center justify-between gap-3">
          {centre ?? <span />}
          {forward}
        </div>
      </nav>
    );
  }
  return (
    <nav
      aria-label="Page navigation"
      className="flex shrink-0 items-center justify-between gap-3 pt-1"
    >
      {previous}
      {centre}
      {forward}
    </nav>
  );
}
