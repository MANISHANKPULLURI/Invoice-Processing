'use client';

import Link from 'next/link';
import { useBatchOf } from '../hooks/useBatchOf';
import { useInvoice } from '../hooks/useInvoice';
import { pdfUrl } from '../lib/api';
import { buildEmailDraft } from '../lib/email';
import { formatTime } from '../lib/format';
import type { Outcome } from '../lib/types';
import { BackLink } from './BackLink';
import { CheckList } from './CheckList';
import { DecisionBadge } from './DecisionBadge';
import { EmailDraftBox } from './EmailDraftBox';
import { FieldsTable } from './FieldsTable';
import { Icon } from './Icon';
import { JourneyBar } from './JourneyBar';
import { PageNav, type NavTarget } from './PageNav';
import { StageTrack } from './StageTrack';
import { ErrorBox, Loading } from './StatusMessage';

const DECISION_LOOK: Record<Outcome, { icon: string; circle: string; edge: string }> = {
  APPROVE: { icon: 'check', circle: 'bg-emerald-600', edge: 'border-l-emerald-600' },
  HOLD: { icon: 'pause', circle: 'bg-amber-500', edge: 'border-l-amber-500' },
  REJECT: { icon: 'x', circle: 'bg-red-600', edge: 'border-l-red-600' },
  CORRECTION_REQUESTED: { icon: 'file', circle: 'bg-slate-500', edge: 'border-l-slate-500' },
};

/**
 * Wraps a result section with a heading.
 */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Shows one check total as a small card.
 */
function Tally({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`rounded-lg border-t-4 bg-white p-3 text-center shadow-sm ${tone}`}>
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-slate-600">{label}</p>
    </div>
  );
}

/**
 * Shows the full result for one invoice: decision, next step, checks, fields, email and history.
 */
export function InvoiceView({ invoiceId }: { invoiceId: string }) {
  const { data, error, loading, reload } = useInvoice(invoiceId);
  const { data: batch } = useBatchOf(data?.batchId ?? null);

  if (loading && data === null) {
    return <Loading label="Loading invoice..." />;
  }
  if (data === null) {
    return <ErrorBox message={error ?? 'Invoice not found.'} onRetry={reload} />;
  }
  const invoice = data;
  const decided = invoice.status === 'DECIDED';
  const draft = buildEmailDraft(invoice);
  const passed = invoice.checks.filter((check) => check.status === 'PASS');
  const failed = invoice.checks.filter((check) => check.status === 'FAIL');
  const skipped = invoice.checks.filter((check) => check.status === 'SKIPPED');
  const look = DECISION_LOOK[invoice.decision ?? 'HOLD'];

  const siblings = batch?.invoices ?? [];
  const position = siblings.findIndex((item) => item.id === invoice.id);
  const before = position > 0 ? siblings[position - 1] : undefined;
  const after = position >= 0 ? siblings[position + 1] : undefined;
  const prev: NavTarget = before
    ? { href: `/invoices/${before.id}`, label: 'Previous invoice', hint: before.fileName }
    : { href: `/runs/${invoice.batchId}`, label: 'Run overview', hint: 'Back to the whole run' };
  const next: NavTarget = after
    ? { href: `/invoices/${after.id}`, label: 'Next invoice', hint: after.fileName }
    : { href: '/runs', label: 'All runs', hint: 'You reached the last invoice' };

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <JourneyBar
          current={3}
          links={['/', '/upload', `/runs/${invoice.batchId}`, `/invoices/${invoice.id}`]}
        />
        <div className="flex gap-4">
          <BackLink href={`/runs/${invoice.batchId}`} label="Back to this run" />
          <Link href="/runs" className="text-sm font-medium text-brand-800 hover:underline">
            All runs
          </Link>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {invoice.fields?.invoiceNumber ?? invoice.fileName}
        </h1>
        <p className="text-sm text-slate-600">
          {invoice.fileName} - uploaded {formatTime(invoice.createdAt)} by {invoice.submitterName}
          {position >= 0 ? ` - invoice ${position + 1} of ${siblings.length}` : ''}
        </p>
      </div>

      {error ? <ErrorBox message={error} /> : null}

      {!decided ? (
        <Section title="Processing">
          <StageTrack invoice={invoice} />
          <p className="text-sm text-slate-600">This page updates by itself.</p>
        </Section>
      ) : (
        <>
          <section
            aria-label="Decision"
            className={`flex gap-4 rounded-xl border border-l-8 border-slate-200 bg-white p-5 shadow-sm ${look.edge}`}
          >
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${look.circle}`}
            >
              <Icon name={look.icon} className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DecisionBadge decision={invoice.decision} />
                {invoice.extractionSource === 'SAVED' ? (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    Saved extraction
                  </span>
                ) : null}
                {invoice.hasTextLayer === false ? (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    Scanned document
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-lg text-slate-900">{invoice.reason}</p>
            </div>
          </section>

          <section
            aria-label="What to do next"
            className="flex gap-4 rounded-xl border border-brand-200 bg-brand-50 p-5"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
              <Icon name="arrow-right" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-semibold text-brand-900">What to do next</h2>
              <p className="mt-1 text-sm text-brand-900">
                {invoice.nextAction ?? 'No action needed.'}
              </p>
            </div>
          </section>

          <Section title="The checks">
            <p className="text-sm text-slate-600">
              Each check asks one question. PASS means it is fine, FAIL means there is a problem,
              and SKIPPED means the information needed to check it was not available.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <Tally
                label="Passed"
                value={passed.length}
                tone="border-emerald-500 text-emerald-800"
              />
              <Tally label="Failed" value={failed.length} tone="border-red-500 text-red-800" />
              <Tally
                label="Skipped"
                value={skipped.length}
                tone="border-slate-400 text-slate-700"
              />
            </div>
            <CheckList checks={invoice.checks} />
          </Section>
        </>
      )}

      <Section title="Extracted fields and original PDF">
        <div className="grid gap-4 lg:grid-cols-2">
          <FieldsTable invoice={invoice} />
          <iframe
            title={`Original PDF ${invoice.fileName}`}
            src={pdfUrl(invoice.id)}
            className="h-[32rem] w-full rounded-lg border border-slate-200 bg-white lg:h-full lg:min-h-[32rem]"
          />
        </div>
      </Section>

      {draft ? (
        <Section title="Email draft">
          <EmailDraftBox draft={draft} />
        </Section>
      ) : null}

      <Section title="Audit history">
        <ol className="space-y-3 border-l-2 border-slate-200 pl-5">
          {invoice.audit.map((event, index) => (
            <li
              key={`${event.at}-${index}`}
              className="relative rounded-lg border border-slate-200 bg-white p-3 text-sm"
            >
              <span
                aria-hidden="true"
                className="absolute top-4 -left-[1.6rem] h-3 w-3 rounded-full bg-brand-600 ring-4 ring-slate-50"
              />
              <p>
                <span className="font-semibold text-slate-800">{event.action}</span>
                <span className="text-slate-500">
                  {' '}
                  - {event.actor}, {formatTime(event.at)}
                </span>
              </p>
              <p className="text-slate-700">{event.detail}</p>
            </li>
          ))}
        </ol>
      </Section>

      <PageNav prev={prev} next={next} />
    </div>
  );
}
