import Link from 'next/link';
import { AppNav } from '../components/AppNav';
import { HowItWorks } from '../components/HowItWorks';
import { Icon } from '../components/Icon';

const FACTS = [
  { value: '15', label: 'checks on every invoice' },
  { value: '50', label: 'PDFs in one run' },
  { value: '3', label: 'possible outcomes' },
];

const OUTCOMES = [
  { label: 'Approve', dot: 'bg-emerald-600', text: 'Ready for payment' },
  { label: 'Hold', dot: 'bg-amber-500', text: 'A person must look' },
  { label: 'Reject', dot: 'bg-red-600', text: 'Must not be paid' },
];

/**
 * Renders the home page on one screen: what the app does, three facts, how an invoice moves, and one next step.
 */
export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col tall:min-h-0 tall:h-full tall:overflow-clip">
      <AppNav minimal />
      <main className="flex w-full min-h-0 flex-1 flex-col gap-8 px-5 py-6 sm:px-8 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:grid-rows-[auto] lg:content-center lg:items-stretch lg:gap-12 lg:py-6">
        <section className="flex w-full max-w-md flex-col gap-5 text-left lg:order-2 lg:max-w-xl lg:justify-between lg:justify-self-end lg:pt-10 lg:text-right">
          <div className="space-y-5">
            <div className="space-y-3">
              <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight text-slate-900 xl:text-5xl">
                <span className="block text-accent-600">Check every</span>
                <span className="block">vendor invoice</span>
                <span className="block">before you pay it</span>
              </h1>
              <p className="max-w-sm text-sm text-slate-600 lg:ml-auto">
                Upload invoice PDFs and get an approve, hold or reject decision for each one, with
                the reason.
              </p>
            </div>

            <ul className="grid grid-cols-3 gap-3 text-left">
              {FACTS.map((fact) => (
                <li
                  key={fact.value}
                  className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-surface p-4"
                >
                  <p className="tabular text-3xl leading-none font-semibold text-slate-900">
                    {fact.value}
                  </p>
                  <p className="text-xs leading-snug text-slate-600">{fact.label}</p>
                </li>
              ))}
            </ul>

            <ul aria-label="Outcomes" className="grid grid-cols-3 gap-3 text-left">
              {OUTCOMES.map((outcome) => (
                <li
                  key={outcome.label}
                  className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-surface p-4"
                >
                  <p className="flex items-center gap-2 text-sm leading-none font-semibold text-slate-900">
                    <span aria-hidden="true" className={`h-2 w-2 rounded-sm ${outcome.dot}`} />
                    {outcome.label}
                  </p>
                  <p className="text-xs leading-snug text-slate-600">{outcome.text}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:flex lg:justify-end lg:pb-6">
            <Link href="/upload" className="btn btn-primary">
              Upload invoices
              <Icon name="arrow-right" className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <section
          aria-label="How an invoice moves"
          className="w-full lg:order-1 lg:h-[min(39rem,calc(100vh-8rem))] lg:pl-6"
        >
          <HowItWorks />
        </section>
      </main>
    </div>
  );
}
