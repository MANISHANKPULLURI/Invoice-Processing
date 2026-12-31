'use client';

import { useState } from 'react';
import { useBatchOf } from '../hooks/useBatchOf';
import { useInvoice } from '../hooks/useInvoice';
import { pdfUrl, rerunInvoice } from '../lib/api';
import { buildEmailDraft } from '../lib/email';
import { formatMoney, formatTime } from '../lib/format';
import { CHECK_INFO } from '../lib/labels';
import type { Invoice, Outcome } from '../lib/types';
import { CheckList } from './CheckList';
import { DecisionBadge } from './DecisionBadge';
import { EmailDraftBox } from './EmailDraftBox';
import { FieldsTable } from './FieldsTable';
import { HelpLink } from './HelpLink';
import { Icon } from './Icon';
import { PageNav, type NavTarget } from './PageNav';
import { ReviewPanel } from './ReviewPanel';
import { StageTrack } from './StageTrack';
import { ErrorBox, Loading } from './StatusMessage';
import { Tabs, type TabItem } from './Tabs';

const DECISION_ICON: Record<Outcome, { icon: string; circle: string }> = {
  APPROVE: { icon: 'check', circle: 'bg-emerald-600' },
  HOLD: { icon: 'pause', circle: 'bg-amber-500' },
  REJECT: { icon: 'x', circle: 'bg-red-600' },
  CORRECTION_REQUESTED: { icon: 'file', circle: 'bg-slate-500' },
};

/**
 * Shows the main facts of an invoice as a short label and value list.
 */
function Facts({ invoice }: { invoice: Invoice }) {
  const fields = invoice.fields;
  const rows: Array<[string, string]> = [
    ['Vendor', fields?.vendorName ?? '-'],
    ['PO', fields?.poNumber ?? '-'],
    ['Total', fields?.total != null ? formatMoney(fields.total, fields.currency) : '-'],
  ];
  return (
    <dl className="divide-y divide-slate-100 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-1.5">
          <dt className="text-slate-500">{label}</dt>
          <dd className="tabular text-right font-medium text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Gives a short plain reason: the names of the failed checks, or the stored reason when none failed.
 */
function summarize(invoice: Invoice): string {
  const failed = invoice.checks.filter((check) => check.status === 'FAIL');
  if (failed.length === 0) {
    return invoice.reason ?? '';
  }
  const names = failed.map((check) => CHECK_INFO[check.code]?.finding ?? check.code);
  return `${failed.length === 1 ? '1 check' : `${failed.length} checks`} failed: ${names.join(', ')}.`;
}

/**
 * Shows the full result for one invoice: decision and facts on the left, tabbed detail on the right.
 */
export function InvoiceView({ invoiceId }: { invoiceId: string }) {
  const { data, error, loading, reload } = useInvoice(invoiceId);
  const { data: batch } = useBatchOf(data?.batchId ?? null);
  const [tab, setTab] = useState('checks');
  const [rerunning, setRerunning] = useState(false);
  const [rerunError, setRerunError] = useState<string | null>(null);

  if (loading && data === null) {
    return <Loading label="Loading invoice..." />;
  }
  if (data === null) {
    return <ErrorBox message={error ?? 'Invoice not found.'} onRetry={reload} />;
  }
  const invoice = data;
  const decided = invoice.status === 'DECIDED';
  const draft = buildEmailDraft(invoice);
  const failed = invoice.checks.filter((check) => check.status === 'FAIL');
  const look = DECISION_ICON[invoice.decision ?? 'HOLD'];

  const siblings = batch?.invoices ?? [];
  const position = siblings.findIndex((item) => item.id === invoice.id);
  const before = position > 0 ? siblings[position - 1] : undefined;
  const after = position >= 0 ? siblings[position + 1] : undefined;
  const prev: NavTarget | null = before
    ? { href: `/invoices/${before.id}`, label: 'Previous invoice', hint: before.fileName }
    : null;
  const all: NavTarget = {
    href: `/runs/${invoice.batchId}`,
    label: 'All invoices in this run',
    hint: 'Back to the whole run',
  };
  const next: NavTarget = after
    ? { href: `/invoices/${after.id}`, label: 'Next invoice', hint: after.fileName }
    : { href: '/runs', label: 'Dashboard', hint: 'You reached the last invoice' };

  const tabs: TabItem[] = [
    ...(decided
      ? [
          {
            id: 'checks',
            label: 'Checks',
            badge:
              invoice.checks.length === 0
                ? 'Not run'
                : failed.length > 0
                  ? `${failed.length} failed`
                  : 'All passed',
          },
        ]
      : []),
    ...(decided && (invoice.decision === 'HOLD' || invoice.reviews.length > 0)
      ? [
          {
            id: 'review',
            label: 'Review',
            badge: invoice.decision === 'HOLD' ? 'Needs decision' : String(invoice.reviews.length),
          },
        ]
      : []),
    { id: 'document', label: 'Fields and PDF' },
    ...(draft ? [{ id: 'email', label: 'Email draft' }] : []),
    { id: 'history', label: 'History', badge: String(invoice.audit.length) },
  ];
  const active = tabs.some((item) => item.id === tab) ? tab : (tabs[0]?.id ?? 'document');

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title truncate text-2xl font-semibold tracking-tight text-slate-900">
            {invoice.fields?.invoiceNumber ?? invoice.fileName}
          </h1>
          <p className="truncate text-sm text-slate-600">
            {invoice.fileName} - uploaded {formatTime(invoice.createdAt)}
            {position >= 0 ? ` - invoice ${position + 1} of ${siblings.length}` : ''}
          </p>
        </div>
      </div>

      {error ? <ErrorBox message={error} /> : null}

      <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col gap-4 lg:overflow-y-auto">
          {!decided ? (
            <section className="rounded-xl border border-slate-200 bg-surface p-4">
              <h2 className="text-sm font-semibold text-slate-900">Processing</h2>
              <div className="mt-3">
                <StageTrack invoice={invoice} />
              </div>
              <p className="mt-3 text-xs text-slate-500">This page updates by itself.</p>
            </section>
          ) : (
            <>
              <section
                aria-label="Decision"
                className="rounded-xl border border-slate-200 bg-surface p-4"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white ${look.circle}`}
                  >
                    <Icon name={look.icon} className="h-5 w-5" />
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <DecisionBadge decision={invoice.decision} />
                    {invoice.extractionSource === 'SAVED' ? (
                      <span className="rounded-sm bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        Saved extraction
                      </span>
                    ) : null}
                    {invoice.hasTextLayer === false ? (
                      <span className="rounded-sm bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        Scanned document
                      </span>
                    ) : null}
                  </div>
                </div>
                <p className="mt-3 text-sm leading-snug text-slate-800">{summarize(invoice)}</p>
                <p className="mt-2">
                  <HelpLink topic="outcomes">What do approve, hold and reject mean?</HelpLink>
                </p>
                {invoice.decision === 'HOLD' ? (
                  <button
                    type="button"
                    onClick={() => setTab('review')}
                    className="btn btn-primary btn-sm mt-3 w-full"
                  >
                    Review this invoice
                  </button>
                ) : null}
              </section>

              <section
                aria-label="What to do next"
                className="rounded-xl border border-slate-200 bg-surface p-4"
              >
                <h2 className="text-sm font-semibold text-slate-900">What to do next</h2>
                <p className="mt-1 text-sm leading-snug text-slate-800">
                  {invoice.nextAction ?? 'No action needed.'}
                </p>
              </section>
            </>
          )}
          <section
            aria-label="Invoice facts"
            className="mt-auto rounded-xl border border-slate-200 bg-surface px-4 py-2"
          >
            <Facts invoice={invoice} />
            {decided ? (
              <div className="flex items-center justify-between border-t border-slate-100 py-2">
                <div>
                  <button
                    type="button"
                    disabled={rerunning}
                    onClick={() => {
                      setRerunError(null);
                      setRerunning(true);
                      rerunInvoice(invoice.id)
                        .then(reload)
                        .catch((cause: unknown) =>
                          setRerunError(
                            cause instanceof Error ? cause.message : 'Could not run again.',
                          ),
                        )
                        .finally(() => setRerunning(false));
                    }}
                    className="btn btn-quiet btn-sm -ml-2"
                  >
                    {rerunning ? 'Starting...' : 'Run the checks again'}
                  </button>
                  {rerunError ? <p className="text-xs text-red-700">{rerunError}</p> : null}
                </div>
                <a
                  href={pdfUrl(invoice.id, true)}
                  download
                  aria-label="Download original PDF"
                  title="Download original PDF"
                  className="btn btn-secondary btn-icon"
                >
                  <Icon name="download" className="h-4 w-4" />
                </a>
              </div>
            ) : null}
          </section>
        </div>

        <section className="flex min-h-[26rem] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0">
          <Tabs label="Invoice detail" tabs={tabs} active={active} onChange={setTab} />
          <div
            role="tabpanel"
            id={`panel-${active}`}
            aria-labelledby={`tab-${active}`}
            className="min-h-0 flex-1 overflow-y-auto p-4"
            key={active}
          >
            {active === 'checks' ? (
              <div className="space-y-3">
                <CheckList checks={invoice.checks} />
              </div>
            ) : null}

            {active === 'review' ? <ReviewPanel invoice={invoice} onDone={reload} /> : null}

            {active === 'document' ? (
              <div className="grid gap-4 lg:h-full lg:grid-cols-2">
                <div className="min-h-0 lg:overflow-y-auto">
                  <FieldsTable invoice={invoice} />
                </div>
                <iframe
                  title={`Original PDF ${invoice.fileName}`}
                  src={`${pdfUrl(invoice.id)}#toolbar=0&navpanes=0&view=FitH`}
                  className="h-[28rem] w-full rounded-lg border border-slate-200 bg-slate-100 lg:h-full"
                />
              </div>
            ) : null}

            {active === 'email' && draft ? <EmailDraftBox draft={draft} /> : null}

            {active === 'history' ? (
              <ol className="space-y-3 border-l-2 border-slate-200 pl-5">
                {invoice.audit.map((event, index) => (
                  <li key={`${event.at}-${index}`} className="relative text-sm">
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 -left-[1.6rem] h-2.5 w-2.5 rounded-full bg-accent-500 ring-4 ring-surface"
                    />
                    <p>
                      <span className="font-semibold text-slate-900">{event.action}</span>
                      <span className="text-slate-500">
                        {' '}
                        - {event.actor}, {formatTime(event.at)}
                      </span>
                    </p>
                    <p className="text-slate-700">{event.detail}</p>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        </section>
      </div>

      <PageNav
        prev={prev}
        middle={all}
        next={next}
        panelColumns="lg:grid-cols-[21rem_minmax(0,1fr)]"
      />
    </>
  );
}
