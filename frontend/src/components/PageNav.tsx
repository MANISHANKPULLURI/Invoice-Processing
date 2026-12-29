import Link from 'next/link';
import { Icon } from './Icon';

export interface NavTarget {
  href: string;
  label: string;
  hint?: string;
}

/**
 * Shows Previous and Next buttons so each page leads clearly to the one before and after it.
 */
export function PageNav({ prev, next }: { prev?: NavTarget | null; next?: NavTarget | null }) {
  return (
    <nav aria-label="Page navigation" className="flex shrink-0 items-stretch justify-between gap-3">
      {prev ? (
        <Link
          href={prev.href}
          className="lift flex min-w-0 items-center gap-3 rounded-lg border border-slate-300 bg-surface px-4 py-2.5 text-left hover:border-accent-500 focus:ring-2 focus:ring-accent-500 focus:outline-none"
        >
          <Icon name="arrow-left" className="h-5 w-5 shrink-0 text-slate-500" />
          <span className="min-w-0">
            <span className="block text-xs text-slate-500">Previous</span>
            <span className="block truncate text-sm font-semibold text-slate-900">
              {prev.label}
            </span>
            {prev.hint ? (
              <span className="block truncate text-xs text-slate-500">{prev.hint}</span>
            ) : null}
          </span>
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          href={next.href}
          className="lift flex min-w-0 items-center gap-3 rounded-lg bg-ink px-4 py-2.5 text-right text-on-ink hover:bg-ink-hover focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 focus:outline-none"
        >
          <span className="min-w-0">
            <span className="block text-xs text-on-ink/60">Next</span>
            <span className="block truncate text-sm font-semibold">{next.label}</span>
            {next.hint ? (
              <span className="block truncate text-xs text-on-ink/60">{next.hint}</span>
            ) : null}
          </span>
          <Icon name="arrow-right" className="h-5 w-5 shrink-0 text-accent-400" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
