'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRuns } from '../hooks/useRuns';
import { ThemeToggle } from './ThemeToggle';
import { ZampMark } from './ZampMark';

/**
 * Renders the top bar: the brand at the left corner, Help, a shortcut to a run in progress and the theme toggle.
 */
export function AppNav({ minimal = false }: { minimal?: boolean }) {
  const pathname = usePathname();
  const { data } = useRuns();
  const active = (data ?? []).filter((run) => !run.complete);
  const latest = minimal ? undefined : active[0];

  return (
    <header className="shrink-0 border-b border-slate-200 bg-surface/90 backdrop-blur">
      <nav
        aria-label="Main"
        className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 sm:px-8"
      >
        <div className="flex flex-col gap-0.5">
          <Link
            href="/"
            className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900"
          >
            <span aria-hidden="true" className="h-5 w-1.5 rounded-sm bg-accent-500" />
            Invoice Processing
          </Link>
          <p className="flex items-center gap-1.5 pl-3.5 text-[11px] leading-none font-medium text-slate-500">
            Built for
            <ZampMark className="h-2.5 w-auto text-accent-500" />
            <span className="text-slate-900">Zamp AI</span>
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {latest ? (
            <Link href={`/runs/${latest.id}`} className="btn btn-secondary btn-sm">
              {active.length === 1 ? '1 run in progress' : `${active.length} runs in progress`}
              {' - '}
              {latest.decided}/{latest.totalInvoices} done
            </Link>
          ) : null}
          <Link
            href="/runs"
            aria-current={pathname === '/runs' ? 'page' : undefined}
            className={`btn btn-sm btn-quiet ${pathname === '/runs' ? 'bg-slate-100 text-slate-900' : ''}`}
          >
            Dashboard
          </Link>
          <Link
            href="/settings"
            aria-current={pathname === '/settings' ? 'page' : undefined}
            className={`btn btn-sm btn-quiet ${pathname === '/settings' ? 'bg-slate-100 text-slate-900' : ''}`}
          >
            Settings
          </Link>
          <Link
            href="/help"
            aria-current={pathname === '/help' ? 'page' : undefined}
            className={`btn btn-sm btn-quiet ${pathname === '/help' ? 'bg-slate-100 text-slate-900' : ''}`}
          >
            Help
          </Link>
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
