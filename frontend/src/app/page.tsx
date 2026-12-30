import { AppNav } from '../components/AppNav';
import { JourneyBar } from '../components/JourneyBar';
import { Lifecycle } from '../components/Lifecycle';
import { PageNav } from '../components/PageNav';

const FACTS = [
  { value: '15', label: 'checks on every invoice', tint: 'bg-slate-50 border-slate-200' },
  { value: '50', label: 'PDFs in one run', tint: 'bg-slate-50 border-slate-200' },
  { value: '3', label: 'outcomes: approve, hold, reject', tint: 'bg-slate-50 border-slate-200' },
];

/**
 * Renders the home page on one screen: what the app does, three facts, how an invoice moves, and one next step.
 */
export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col tall:h-dvh tall:overflow-clip">
      <AppNav minimal />
      <main className="mx-auto flex w-full max-w-6xl min-h-0 flex-1 flex-col gap-8 px-4 py-6 sm:px-6 lg:grid lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:items-center lg:gap-12 lg:py-6">
        <section className="mx-auto w-full max-w-md space-y-5 text-center">
          <div className="flex justify-center">
            <JourneyBar current={0} links={['/', null, null, null]} />
          </div>
          <div className="space-y-3">
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Check every vendor invoice before you pay it
            </h1>
            <p className="text-slate-600">
              Upload invoice PDFs and get an approve, hold or reject decision for each one, with the
              reason.
            </p>
          </div>

          <ul className="grid grid-cols-3 gap-3">
            {FACTS.map((fact) => (
              <li key={fact.value} className={`rounded-xl border p-3 ${fact.tint}`}>
                <p className="tabular text-3xl font-semibold text-slate-900">{fact.value}</p>
                <p className="mt-1 text-xs leading-snug text-slate-600">{fact.label}</p>
              </li>
            ))}
          </ul>

          <div className="mx-auto w-fit">
            <PageNav next={{ href: '/upload', label: 'Upload invoices', hint: 'Step 2' }} />
          </div>
        </section>

        <section
          aria-label="How an invoice moves"
          className="mx-auto min-h-0 w-full max-w-[28rem] lg:h-full"
        >
          <Lifecycle />
        </section>
      </main>
    </div>
  );
}
