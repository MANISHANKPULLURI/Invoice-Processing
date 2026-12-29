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
    <nav aria-label="Page navigation" className="flex items-stretch justify-between gap-3 pt-4">
      {prev ? (
        <Link
          href={prev.href}
          className="lift flex min-w-0 items-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-left hover:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:outline-none"
        >
          <Icon name="arrow-left" className="h-5 w-5 shrink-0 text-brand-700" />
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
          className="lift flex min-w-0 items-center gap-3 rounded-lg bg-brand-700 px-4 py-3 text-right text-white hover:bg-brand-800 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none"
        >
          <span className="min-w-0">
            <span className="block text-xs text-brand-100">Next</span>
            <span className="block truncate text-sm font-semibold">{next.label}</span>
            {next.hint ? (
              <span className="block truncate text-xs text-brand-100">{next.hint}</span>
            ) : null}
          </span>
          <Icon name="arrow-right" className="h-5 w-5 shrink-0" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
