import type { ReactNode } from 'react';
import { AppNav } from './AppNav';

/**
 * Wraps a screen in the nav and a fixed-height workspace, so only inner panels scroll on desktop.
 */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col tall:h-dvh tall:overflow-clip">
      <AppNav />
      <main className="flex min-h-0 w-full flex-1 flex-col gap-4 px-5 py-5 sm:px-8">
        {children}
      </main>
    </div>
  );
}
