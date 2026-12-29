'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRuns } from '../hooks/useRuns';
import { ThemeToggle } from './ThemeToggle';

const WORK_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/upload', label: 'New run' },
  { href: '/runs', label: 'Runs' },
];

/**
 * Renders the top bar with the brand at the left corner, the main links and a shortcut to a run in progress.
 */
export function AppNav({ minimal = false }: { minimal?: boolean }) {
  const pathname = usePathname();
  const { data } = useRuns();
  const active = (data ?? []).filter((run) => !run.complete);
  const latest = minimal ? undefined : active[0];
  const links = [...(minimal ? [] : WORK_LINKS), { href: '/help', label: 'Help' }];

  return (
    <header className="shrink-0 border-b border-slate-200 bg-surface/90 backdrop-blur">
      <nav
        aria-label="Main"
        className="flex w-full flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3 sm:px-8"
      >
        <Link
          href="/"
          className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900"
        >
          <span aria-hidden="true" className="h-5 w-1.5 rounded-sm bg-accent-500" />
          Invoice Processing
        </Link>
        <ul className="flex items-center gap-5">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={pathname === link.href ? 'page' : undefined}
                className={`text-sm font-medium underline-offset-[10px] hover:text-slate-900 ${
                  pathname === link.href
                    ? 'text-slate-900 underline decoration-accent-500 decoration-2'
                    : 'text-slate-500'
                }`}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-3">
          {latest ? (
            <Link
              href={`/runs/${latest.id}`}
              className="rounded-full bg-accent-100 px-3 py-1 text-xs font-semibold text-accent-700 ring-1 ring-accent-500/40 ring-inset hover:bg-accent-200"
            >
              {active.length === 1 ? '1 run in progress' : `${active.length} runs in progress`}
              {' - '}
              {latest.decided}/{latest.totalInvoices} done
            </Link>
          ) : null}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
