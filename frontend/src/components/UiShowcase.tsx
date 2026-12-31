'use client';

import { useEffect, useState } from 'react';

const STEPS = [
  { id: 'upload', label: 'Upload', note: 'Add PDFs or pick a sample, with your name and email.' },
  { id: 'run', label: 'Run', note: 'Watch each invoice move through five stages live.' },
  { id: 'result', label: 'Result', note: 'See the decision, each check and the words read.' },
  { id: 'review', label: 'Review', note: 'Fraud holds come first for a person to decide.' },
  { id: 'insights', label: 'Insights', note: 'Charts, filters and a report for every run.' },
];

const DURATION_MS = 2800;

/**
 * Draws the small mock preview for one showcase step.
 */
function Preview({ step }: { step: string }) {
  if (step === 'upload') {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border-2 border-dashed border-accent-300 bg-accent-50 p-4">
        <div className="space-y-2 text-center">
          <p className="text-xs font-medium text-slate-700">Drop PDFs here</p>
          <span className="inline-block rounded-lg bg-ink px-4 py-1.5 text-xs font-semibold text-on-ink">
            Choose files
          </span>
        </div>
      </div>
    );
  }
  if (step === 'run') {
    return (
      <div className="h-36 rounded-xl border border-slate-200 bg-surface p-4">
        <div className="flex gap-1.5">
          {['Read', 'Extract', 'Validate', 'Match', 'Decide'].map((stage, index) => (
            <span
              key={stage}
              className={`flex-1 rounded-sm px-1 py-1 text-center text-[10px] font-semibold ${
                index < 3
                  ? 'bg-emerald-50 text-emerald-700'
                  : index === 3
                    ? 'bg-accent-100 text-accent-700'
                    : 'bg-slate-100 text-slate-500'
              }`}
            >
              {stage}
            </span>
          ))}
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="showcase-bar h-full w-3/5 rounded-full bg-accent-500" />
        </div>
        <p className="mt-3 text-xs text-slate-600">3 of 5 invoices decided</p>
      </div>
    );
  }
  if (step === 'result') {
    return (
      <div className="h-36 rounded-xl border border-slate-200 bg-surface p-4">
        <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
          Approve
        </span>
        <div className="mt-3 space-y-2">
          {['Vendor is approved', 'Numbers add up', 'Within the PO budget'].map((line) => (
            <div key={line} className="flex items-center gap-2 text-xs text-slate-600">
              <span className="h-2 w-2 rounded-sm bg-emerald-600" />
              {line}
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (step === 'review') {
    return (
      <div className="h-36 rounded-xl border border-slate-200 bg-surface p-4">
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-red-700 uppercase">
            Fraud risk
          </p>
          <p className="text-xs font-medium text-slate-900">Bank account differs from records</p>
        </div>
        <div className="mt-2 space-y-1.5">
          <span className="block h-3 w-4/5 rounded-sm bg-slate-100" />
          <span className="block h-3 w-3/5 rounded-sm bg-slate-100" />
        </div>
      </div>
    );
  }
  return (
    <div className="h-36 rounded-xl border border-slate-200 bg-surface p-4">
      <div className="flex items-center gap-5">
        <span
          aria-hidden="true"
          className="h-16 w-16 shrink-0 rounded-full"
          style={{
            background:
              'conic-gradient(#2563eb 0 33%, #0ea5e9 33% 55%, #14b8a6 55% 72%, #f59e0b 72% 88%, #ef4444 88% 100%)',
          }}
        />
        <div className="flex-1 space-y-2">
          {[85, 55, 35].map((width, index) => (
            <span key={width} className="flex items-center gap-2">
              <span
                className="block h-2.5 rounded-sm"
                style={{
                  width: `${width}%`,
                  backgroundColor: ['#2563eb', '#0ea5e9', '#14b8a6'][index],
                }}
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Shows an auto-advancing animated walkthrough of each screen, with clickable steps.
 */
export function UiShowcase() {
  const [active, setActive] = useState(0);
  const step = STEPS[active] ?? STEPS[0];

  useEffect(() => {
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      return;
    }
    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % STEPS.length);
    }, DURATION_MS);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="rounded-xl border border-accent-200 bg-accent-50 p-4">
      <div role="tablist" aria-label="Screen showcase" className="flex flex-wrap gap-1.5">
        {STEPS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={index === active}
            onClick={() => setActive(index)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              index === active
                ? 'bg-accent-500 text-white'
                : 'bg-surface text-slate-700 hover:bg-accent-100'
            }`}
          >
            {index + 1}. {item.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        key={step?.id}
        className="showcase-step mt-3 rounded-xl border border-slate-200 bg-surface p-3"
      >
        {step ? <Preview step={step.id} /> : null}
        <p className="mt-3 text-sm text-slate-700">{step?.note}</p>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-accent-100">
          <div
            key={`${active}-bar`}
            className="showcase-progress h-full rounded-full bg-accent-500"
          />
        </div>
      </div>
    </div>
  );
}
