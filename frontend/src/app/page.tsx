import Link from 'next/link';
import { AppNav } from '../components/AppNav';
import { Lifecycle } from '../components/Lifecycle';

/**
 * Renders the home page: what the app does, the invoice lifecycle and the start button.
 */
export default function HomePage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <section className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            From PDF to decision
          </h1>
          <p className="mt-2 text-slate-600">
            Vendors send you invoices. This app checks each one against your purchase orders and
            vendor records and tells you whether to pay it.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/upload"
              className="rounded-md bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 focus:outline-none"
            >
              Start processing invoices
            </Link>
            <Link href="/runs" className="text-sm font-medium text-teal-800 hover:underline">
              View past runs
            </Link>
          </div>
        </section>

        <section aria-labelledby="life-heading" className="space-y-3">
          <h2 id="life-heading" className="text-lg font-semibold text-slate-900">
            The life of an invoice
          </h2>
          <Lifecycle />
        </section>

        <section aria-labelledby="outcome-heading" className="space-y-3">
          <h2 id="outcome-heading" className="text-lg font-semibold text-slate-900">
            Three outcomes
          </h2>
          <ul className="flex flex-wrap gap-3 text-sm">
            <li className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-900 ring-1 ring-emerald-600/30 ring-inset">
              <strong>Approve</strong> - ready to pay
            </li>
            <li className="rounded-full bg-amber-50 px-3 py-1 text-amber-900 ring-1 ring-amber-600/30 ring-inset">
              <strong>Hold</strong> - a person must look
            </li>
            <li className="rounded-full bg-red-50 px-3 py-1 text-red-900 ring-1 ring-red-600/30 ring-inset">
              <strong>Reject</strong> - do not pay
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
