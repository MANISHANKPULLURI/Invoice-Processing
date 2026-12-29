import Link from 'next/link';
import { AppNav } from '../components/AppNav';
import { Icon } from '../components/Icon';
import { JourneyBar } from '../components/JourneyBar';
import { Lifecycle } from '../components/Lifecycle';

/**
 * Renders the home page on one screen: who it is for, how an invoice moves, and one next step.
 */
export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <AppNav />
      <main className="mx-auto flex w-full max-w-6xl min-h-0 flex-1 flex-col gap-8 px-4 py-6 sm:px-6 lg:grid lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:items-center lg:gap-14">
        <section className="space-y-6">
          <JourneyBar current={0} links={['/', null, null, null]} />
          <div className="space-y-3">
            <p className="inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-800">
              For accounts payable teams
            </p>
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Check every vendor invoice before you pay it
            </h1>
            <p className="text-slate-600">
              Upload the PDFs. The app reads each one, checks it against your purchase orders and
              vendor records, and tells you what to approve, hold or reject.
            </p>
          </div>

          <aside className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">
              AP
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                You are an accounts payable analyst
              </p>
              <p className="mt-1 text-sm text-slate-600">
                About 400 vendor invoices arrive each month. Your job is to pay each one once, to
                the right account, within its purchase order.
              </p>
            </div>
          </aside>

          <Link
            href="/upload"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-brand-800 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none"
          >
            Start with step 1: Upload
            <Icon name="arrow-right" className="h-5 w-5" />
          </Link>
        </section>

        <section aria-label="How an invoice moves" className="min-h-0 lg:h-full lg:py-2">
          <Lifecycle />
        </section>
      </main>
    </div>
  );
}
