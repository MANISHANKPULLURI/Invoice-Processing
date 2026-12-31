'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { BULK_SETS, CHECK_INFO, SAMPLE_INFO } from '../lib/labels';
import { EDGE_CASES } from '../lib/edge-cases';
import { CHECK_ORDER, GLOSSARY, HELP_TOPICS, describeFrom } from '../lib/help';
import { Icon } from './Icon';
import { UiShowcase } from './UiShowcase';
import { PageNav, type NavTarget } from './PageNav';

/**
 * Subscribes to changes of the address hash, which selects the help topic.
 */
function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

/**
 * Reads the current address hash without the leading symbol.
 */
function readHash(): string {
  return window.location.hash.slice(1);
}

const OUTCOME_LOOK = {
  Reject: 'bg-red-50 text-red-900 ring-red-600/25',
  Hold: 'bg-amber-50 text-amber-900 ring-amber-600/25',
  'Hold, fraud risk': 'bg-red-50 text-red-900 ring-red-600/25',
  Passes: 'bg-emerald-50 text-emerald-900 ring-emerald-600/25',
  'Reject or hold': 'bg-amber-50 text-amber-900 ring-amber-600/25',
  'Strictest wins': 'bg-accent-50 text-accent-700 ring-accent-500/25',
  'Checked normally': 'bg-accent-50 text-accent-700 ring-accent-500/25',
};

/**
 * Delays each card a little after the one before it, so a list slides in from the top.
 */
function cardDelay(index: number): { animationDelay: string } {
  return { animationDelay: `${Math.min(index, 8) * 45}ms` };
}

/**
 * Shows a short boxed paragraph with a heading.
 */
function Box({ title, tone, children }: { title: string; tone: string; children: ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 ${tone}`}>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <div className="mt-1 text-sm leading-relaxed text-slate-700">{children}</div>
    </div>
  );
}

/**
 * Shows the body of the Start here topic.
 */
function StartTopic() {
  const steps = [
    { title: 'Upload', text: 'Add invoice PDFs, or pick a sample.', href: '/upload' },
    {
      title: 'Run',
      text: 'Watch each invoice move through five stages: read, extract, validate, match, decide.',
      href: '/runs',
    },
    {
      title: 'Result',
      text: 'Open an invoice to see why it was approved, held or rejected.',
      href: '/runs',
    },
    {
      title: 'Review',
      text: 'A person decides what to do with every hold, using the next step shown.',
      href: '/runs',
    },
  ];
  return (
    <div className="space-y-4">
      <p className="text-slate-700">
        This app checks vendor invoices before you pay them. AI reads the fields from each PDF.
        Fixed rules decide. The AI never makes the decision.
      </p>
      <UiShowcase />
      <ol className="grid gap-3 sm:grid-cols-2">
        {steps.map((step, index) => (
          <li key={step.title} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-900">
              {index + 1}. {step.title}
            </p>
            <p className="mt-1 text-sm text-slate-600">{step.text}</p>
            <Link
              href={step.href}
              className="mt-2 inline-block text-xs font-semibold text-accent-700 hover:underline"
            >
              {index === 0 ? 'Go to Upload' : 'Go to Runs'}
            </Link>
          </li>
        ))}
      </ol>
      <p className="text-sm text-slate-600">
        Every check is explained under The 15 checks. Thresholds such as tolerance and the approval
        limit can be changed in{' '}
        <Link href="/settings" className="font-semibold text-accent-700 hover:underline">
          Settings
        </Link>
        , and every run can be downloaded as a PDF report.
      </p>
    </div>
  );
}

/**
 * Shows the body of the outcomes topic.
 */
function OutcomesTopic() {
  return (
    <div className="space-y-3">
      <Box title="Approve - ready for payment" tone="border-emerald-200 bg-emerald-50">
        Every check passed and none had to be skipped.
      </Box>
      <Box title="Hold - a person must look" tone="border-amber-200 bg-amber-50">
        At least one check failed, or could not run because information was missing. The result
        lists what failed and what to do next.
      </Box>
      <Box title="Reject - must not be paid" tone="border-red-200 bg-red-50">
        The invoice repeats one that was already approved, or the document is a receipt, not an
        invoice.
      </Box>
      <Box title="Correction requested" tone="border-slate-200 bg-slate-50">
        A reviewer asked the vendor for a corrected invoice. Duplicate checks ignore it, so the
        corrected copy can be uploaded normally.
      </Box>
      <p className="text-sm text-slate-600">
        The strictest result wins: if one check says reject and another says hold, the invoice is
        rejected.
      </p>
    </div>
  );
}

/**
 * Shows the body of the checks topic, highlighting the check named in the address.
 */
function ChecksTopic({ focus }: { focus: string }) {
  return (
    <div className="space-y-3">
      <p className="text-slate-700">
        Every invoice goes through all 15 checks, in this order. A check passes, fails, or is
        skipped when the information it needs is missing.
      </p>
      <ul className="space-y-3">
        {CHECK_ORDER.map((check, index) => {
          const info = CHECK_INFO[check.code];
          const focused = focus === `check-${check.code}`;
          return (
            <li
              key={check.code}
              id={`check-${check.code}`}
              style={cardDelay(index)}
              className={`card-in rounded-xl border bg-surface p-4 ${
                focused ? 'border-accent-500 ring-2 ring-accent-500/40' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  {info?.title ?? check.code}
                </h3>
                <span className="font-mono text-xs text-slate-400">{check.code}</span>
                <span
                  className={`rounded-sm px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${OUTCOME_LOOK[check.outcome]}`}
                >
                  {check.outcome}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-700">{info?.explain}</p>
              <p className="mt-2 text-sm text-slate-600">
                <span className="font-medium text-slate-800">If it fails: </span>
                {check.then}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Shows the situations where the app behaves differently from the straightforward approval.
 */
function EdgeCasesTopic() {
  const total = EDGE_CASES.reduce((sum, group) => sum + group.cases.length, 0);
  return (
    <div className="space-y-5">
      <p className="text-slate-700">
        {total} situations where the app has to do more than approve. Each one is covered by an
        automated test.
      </p>
      {EDGE_CASES.map((group, groupIndex) => {
        const before = EDGE_CASES.slice(0, groupIndex).reduce(
          (sum, item) => sum + item.cases.length,
          0,
        );
        return (
          <section key={group.group} aria-label={group.group} className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">{group.group}</h3>
            <ul className="grid gap-3 xl:grid-cols-2">
              {group.cases.map((item, index) => (
                <li
                  key={item.title}
                  style={cardDelay(index)}
                  className="card-in flex gap-3 rounded-xl border border-slate-200 bg-surface p-4 transition-colors hover:border-accent-300"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-500 text-xs font-bold text-white">
                    {before + index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                      <span
                        className={`rounded-sm px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${OUTCOME_LOOK[item.outcome]}`}
                      >
                        {item.outcome}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{item.situation}</p>
                    <p className="mt-2 text-sm text-slate-800">{item.result}</p>
                    {item.sample ? (
                      <p className="mt-2 text-xs font-medium text-accent-700">
                        Try the sample: {item.sample}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Shows the body of the reading-a-result topic.
 */
function ResultTopic() {
  const parts = [
    ['Decision', 'The outcome and the reason in plain words.'],
    ['What to do next', 'The action for the person handling the invoice.'],
    [
      'Checks tab',
      'Failed and skipped checks first, with the value on the invoice beside the value expected. Passed checks are folded away.',
    ],
    [
      'Fields and PDF',
      'Every extracted field with the exact words read from the document, next to the original PDF.',
    ],
    [
      'Email draft',
      'A message to the vendor, addressed to the email on file, listing what to fix.',
    ],
    ['History', 'Every step the invoice went through, with who did it and when.'],
  ];
  return (
    <div className="space-y-4">
      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
        {parts.map(([term, text]) => (
          <div key={term} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-sm font-semibold text-slate-900">{term}</dt>
            <dd className="text-sm text-slate-600">{text}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        <Box title="Saved extraction" tone="border-slate-200 bg-slate-50">
          A bundled sample whose AI call failed uses its stored result, and the result says so.
        </Box>
        <Box title="Scanned document" tone="border-slate-200 bg-slate-50">
          The PDF has no text, so its pages were read as images.
        </Box>
      </div>
    </div>
  );
}

/**
 * Shows the body of the terms topic.
 */
function TermsTopic() {
  return (
    <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
      {GLOSSARY.map((entry) => (
        <div key={entry.term} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <dt className="text-sm font-semibold text-slate-900">{entry.term}</dt>
          <dd className="text-sm text-slate-600">{entry.meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Shows the body of the samples topic.
 */
function SamplesTopic() {
  return (
    <div className="space-y-4">
      <p className="text-slate-700">
        Each sample shows one situation. Add them one at a time, or run a whole mix.
      </p>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
        {Object.values(SAMPLE_INFO).map((info) => (
          <li key={info.title} className="px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">{info.title}</p>
            <p className="text-sm text-slate-600">{info.text}</p>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        {BULK_SETS.map((set) => (
          <Box
            key={set.count}
            title={`${set.title} - ${set.count} invoices`}
            tone="border-accent-200 bg-accent-50"
          >
            {set.text}
          </Box>
        ))}
      </div>
      <Link
        href="/upload"
        className="inline-block text-sm font-semibold text-accent-700 hover:underline"
      >
        Open Upload to try them
      </Link>
    </div>
  );
}

/**
 * Shows the body of the limits topic.
 */
function LimitsTopic() {
  const limits = [
    'A run holds 1 to 50 PDFs, up to 10 MB each and 50 MB in total.',
    'The AI only reads fields. It never approves or rejects anything.',
    'You can leave a run at any time. It keeps going on the server and stays under Runs.',
    'Amounts are shown in rupees with Indian digit grouping and two decimals.',
    'If the AI is unavailable, a bundled sample uses its stored result and any other file is held for a person.',
  ];
  return (
    <ul className="space-y-2">
      {limits.map((limit) => (
        <li
          key={limit}
          className="flex gap-3 rounded-xl border border-slate-200 bg-surface p-3 text-sm text-slate-700"
        >
          <span className="mt-0.5 text-accent-600">
            <Icon name="check" className="h-4 w-4" />
          </span>
          {limit}
        </li>
      ))}
    </ul>
  );
}

/**
 * Renders the help screen: topics on the left, the chosen topic on the right, and a way back.
 */
export function HelpView() {
  const hash = useSyncExternalStore(subscribe, readHash, () => '');
  const from = useSearchParams().get('from');
  const panel = useRef<HTMLDivElement>(null);
  const topicId = hash.startsWith('check-')
    ? 'checks'
    : (HELP_TOPICS.find((topic) => topic.id === hash)?.id ?? 'start');
  const index = HELP_TOPICS.findIndex((topic) => topic.id === topicId);
  const topic = HELP_TOPICS[index] ?? HELP_TOPICS[0];
  const backLabel = from ? describeFrom(from) : null;
  const suffix = from ? `?from=${encodeURIComponent(from)}` : '';

  useEffect(() => {
    const target = hash.startsWith('check-') ? document.getElementById(hash) : null;
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'start' });
    } else if (panel.current) {
      panel.current.scrollTop = 0;
    }
  }, [hash, topicId]);

  const before = HELP_TOPICS[index - 1];
  const after = HELP_TOPICS[index + 1];
  const prev: NavTarget = before
    ? { href: `/help${suffix}#${before.id}`, label: before.title, hint: 'Previous topic' }
    : { href: '/', label: 'Home', hint: 'Back to the start' };
  const next: NavTarget = after
    ? { href: `/help${suffix}#${after.id}`, label: after.title, hint: 'Next topic' }
    : { href: '/upload', label: 'Try it: Upload', hint: 'Step 2' };

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title text-2xl font-semibold tracking-tight text-slate-900">Help</h1>
          <p className="text-sm text-slate-600">How the app decides, and what each screen shows.</p>
        </div>
        {from && backLabel ? (
          <Link href={from} className="btn btn-secondary btn-sm">
            &larr; Back to {backLabel}
          </Link>
        ) : null}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav
          aria-label="Help topics"
          className="rounded-xl border border-slate-200 bg-surface p-2 lg:self-start"
        >
          <ol className="flex gap-1 overflow-x-auto lg:flex-col">
            {HELP_TOPICS.map((item, position) => {
              const selected = item.id === topicId;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={selected ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap focus:ring-2 focus:ring-accent-500 focus:outline-none ${
                      selected
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
                        selected ? 'bg-accent-500 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {position + 1}
                    </span>
                    {item.title}
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>

        <section
          aria-label={topic?.title}
          className="flex min-h-[24rem] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0"
        >
          <header className="shrink-0 border-b border-slate-200 px-5 py-4">
            <h2 key={topicId} className="enter text-lg font-semibold text-slate-900">
              {topic?.title}
            </h2>
          </header>
          <div key={topicId} ref={panel} className="enter min-h-0 flex-1 overflow-y-auto p-5">
            {topicId === 'start' ? <StartTopic /> : null}
            {topicId === 'outcomes' ? <OutcomesTopic /> : null}
            {topicId === 'checks' ? <ChecksTopic focus={hash} /> : null}
            {topicId === 'edge-cases' ? <EdgeCasesTopic /> : null}
            {topicId === 'result' ? <ResultTopic /> : null}
            {topicId === 'terms' ? <TermsTopic /> : null}
            {topicId === 'samples' ? <SamplesTopic /> : null}
            {topicId === 'limits' ? <LimitsTopic /> : null}
          </div>
        </section>
      </div>

      <PageNav prev={prev} next={next} />
    </>
  );
}
