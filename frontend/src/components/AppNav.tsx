'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRuns } from '../hooks/useRuns';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/upload', label: 'New run' },
  { href: '/runs', label: 'Runs' },
];

/**
 * Renders the top bar with the brand, the main links and a shortcut to a run in progress.
 */
export function AppNav() {
  const pathname = usePathname();
  const { data } = useRuns();
  const active = (data ?? []).filter((run) => !run.complete);
  const latest = active[0];

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6"
      >
        <Link href="/" className="text-base font-semibold tracking-tight text-brand-800">
          Invoice Processing
        </Link>
        <ul className="flex items-center gap-4">
          {LINKS.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={pathname === link.href ? 'page' : undefined}
                className={`text-sm font-medium hover:text-brand-800 ${
                  pathname === link.href
                    ? 'text-brand-800 underline underline-offset-4'
                    : 'text-slate-600'
                }`}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        {latest ? (
          <Link
            href={`/runs/${latest.id}`}
            className="ml-auto rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-600/30 ring-inset hover:bg-brand-100"
          >
            {active.length === 1 ? '1 run in progress' : `${active.length} runs in progress`}
            {' - '}
            {latest.decided}/{latest.totalInvoices} done
          </Link>
        ) : null}
      </nav>
    </header>
  );
}
