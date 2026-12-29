'use client';

import Link from 'next/link';
import { useInvoice } from '../hooks/useInvoice';
import { pdfUrl } from '../lib/api';
import { buildEmailDraft } from '../lib/email';
import { formatTime } from '../lib/format';
import { BackLink } from './BackLink';
import { CheckList } from './CheckList';
import { DecisionBadge } from './DecisionBadge';
import { EmailDraftBox } from './EmailDraftBox';
import { FieldsTable } from './FieldsTable';
import { StageTrack } from './StageTrack';
import { ErrorBox, Loading } from './StatusMessage';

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
 * Shows the full result for one invoice: decision, next step, checks, fields, email and history.
 */
export function InvoiceView({ invoiceId }: { invoiceId: string }) {
  const { data, error, loading, reload } = useInvoice(invoiceId);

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
  const skipped = invoice.checks.filter((check) => check.status === 'SKIPPED');

  return (
    <div className="space-y-8">
      <div>
        <div className="flex gap-4">
          <BackLink href={`/runs/${invoice.batchId}`} label="Back to this run" />
          <Link href="/runs" className="text-sm font-medium text-teal-800 hover:underline">
            All runs
          </Link>
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          {invoice.fields?.invoiceNumber ?? invoice.fileName}
        </h1>
        <p className="text-sm text-slate-600">
          {invoice.fileName} - uploaded {formatTime(invoice.createdAt)} by {invoice.submitterName}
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
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="flex flex-wrap items-center gap-3">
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
            <p className="mt-3 text-lg text-slate-900">{invoice.reason}</p>
          </section>

          <Section title="What to do next">
            <p className="rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
              {invoice.nextAction ?? 'No action needed.'}
            </p>
          </Section>

          <Section title={`Checks (${failed.length} failed, ${skipped.length} skipped)`}>
            <p className="text-sm text-slate-600">
              Each check asks one question. PASS means it is fine, FAIL means there is a problem,
              and SKIPPED means the information needed to check it was not available.
            </p>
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
        <ol className="space-y-2 border-l-2 border-slate-200 pl-4">
          {invoice.audit.map((event, index) => (
            <li key={`${event.at}-${index}`} className="text-sm">
              <span className="font-semibold text-slate-800">{event.action}</span>
              <span className="text-slate-500">
                {' '}
                - {event.actor}, {formatTime(event.at)}
              </span>
              <p className="text-slate-700">{event.detail}</p>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
