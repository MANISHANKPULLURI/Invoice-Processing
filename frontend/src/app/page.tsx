import Link from 'next/link';
import { AppNav } from '../components/AppNav';
import { Lifecycle } from '../components/Lifecycle';

const PARTIES = [
  {
    title: 'Vendor',
    text: 'The seller. Delivers goods or services and emails an invoice asking to be paid.',
  },
  {
    title: 'Your accounts team',
    text: 'The buyer. Uses this app to check each invoice before any money moves.',
  },
  {
    title: 'Decision',
    text: 'Approve, hold or reject, with the reasons, so a person only reviews what needs a look.',
  },
];

const OUTCOMES = [
  {
    name: 'Approve',
    style: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    text: 'Every check passed. Ready for payment.',
  },
  {
    name: 'Hold',
    style: 'border-amber-300 bg-amber-50 text-amber-900',
    text: 'Something is wrong or unclear. A person must look.',
  },
  {
    name: 'Reject',
    style: 'border-red-300 bg-red-50 text-red-900',
    text: 'Must not be paid, for example a duplicate invoice.',
  },
];

const CATCHES = [
  'A duplicate invoice with a different number format, such as INV-0045 and INV/45',
  'A changed bank account, flagged as possible fraud',
  'A purchase order overspent by invoices split into several parts',
  'A scanned invoice with no invoice number',
];

/**
 * Renders the home page that explains the invoice lifecycle and links to the app.
 */
export default function HomePage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6">
        <section className="max-w-3xl">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            From PDF to decision
          </h1>
          <p className="mt-3 text-lg text-slate-600">
            Vendors send invoices as PDFs. This app reads each one, checks it against your purchase
            orders and vendor records, and tells you whether to pay it, hold it or reject it, with
            every step visible.
          </p>
          <Link
            href="/upload"
            className="mt-6 inline-block rounded-md bg-teal-700 px-6 py-3 text-base font-semibold text-white hover:bg-teal-800 focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 focus:outline-none"
          >
            Start processing invoices
          </Link>
        </section>

        <section aria-labelledby="who-heading" className="space-y-4">
          <h2 id="who-heading" className="text-xl font-semibold text-slate-900">
            Who is who
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {PARTIES.map((party) => (
              <li key={party.title} className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="font-semibold text-slate-900">{party.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{party.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="life-heading" className="space-y-4">
          <h2 id="life-heading" className="text-xl font-semibold text-slate-900">
            The life of an invoice
          </h2>
          <Lifecycle />
        </section>

        <section aria-labelledby="outcome-heading" className="space-y-4">
          <h2 id="outcome-heading" className="text-xl font-semibold text-slate-900">
            Three possible outcomes
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {OUTCOMES.map((outcome) => (
              <li key={outcome.name} className={`rounded-xl border p-4 ${outcome.style}`}>
                <h3 className="font-semibold">{outcome.name}</h3>
                <p className="mt-1 text-sm">{outcome.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="catch-heading" className="space-y-4">
          <h2 id="catch-heading" className="text-xl font-semibold text-slate-900">
            What it catches
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            {CATCHES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl bg-teal-700 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <p className="text-lg font-semibold">Ready to try it with real invoices?</p>
          <Link
            href="/upload"
            className="mt-4 inline-block rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-teal-700 focus:outline-none sm:mt-0"
          >
            Start processing invoices
          </Link>
        </section>
      </main>
    </>
  );
}
