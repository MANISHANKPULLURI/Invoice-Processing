import Link from 'next/link';

/**
 * Renders the top navigation bar.
 */
export function AppNav() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6"
      >
        <Link href="/" className="text-base font-semibold tracking-tight text-teal-800">
          Invoice Processing
        </Link>
        <Link href="/upload" className="text-sm font-medium text-slate-600 hover:text-teal-800">
          New run
        </Link>
      </nav>
    </header>
  );
}
