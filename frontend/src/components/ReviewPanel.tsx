'use client';

import { useState } from 'react';
import { useStoredText } from '../hooks/useStoredText';
import { getInvoice, submitReview } from '../lib/api';
import { formatTime } from '../lib/format';
import type { Invoice, ReviewActionName } from '../lib/types';
import { ErrorBox } from './StatusMessage';

const ACTION_LABEL: Record<string, string> = {
  APPROVE: 'Approved',
  REJECT: 'Rejected',
  REQUEST_CORRECTION: 'Correction requested',
};

const FIELD =
  'mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm focus:border-accent-500 focus:ring-2 focus:ring-accent-500/30 focus:outline-none';

/**
 * Waits until the server has applied the decision, which shows up as one more review on the invoice.
 */
async function waitForReview(invoiceId: string, before: number): Promise<boolean> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const fresh = await getInvoice(invoiceId);
    if (fresh.reviews.length > before) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/**
 * Lets a person approve, reject or ask for a correction on a held invoice, and lists earlier decisions.
 */
export function ReviewPanel({ invoice, onDone }: { invoice: Invoice; onDone: () => void }) {
  const [name, setName] = useStoredText('reviewerName');
  const [note, setNote] = useState('');
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const failed = invoice.checks.filter((check) => check.status === 'FAIL');
  const fraud = failed.some((check) => check.severity === 'FRAUD');
  const open = invoice.decision === 'HOLD';
  const filled = name.trim() !== '' && note.trim() !== '';
  const canApprove = filled && (!fraud || verified) && !busy;
  const canOther = filled && !busy;

  /**
   * Sends the decision, then waits for the server to apply it before refreshing the page.
   */
  async function decide(action: ReviewActionName): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      await submitReview(invoice.id, {
        action,
        reviewerName: name.trim(),
        note: note.trim(),
        verifiedByPhone: verified,
      });
      const applied = await waitForReview(invoice.id, invoice.reviews.length);
      if (!applied) {
        setError('The decision was not applied. Run the checks again and try once more.');
      }
      setNote('');
      setVerified(false);
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The decision could not be sent.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {open ? (
        <section aria-label="Your decision" className="space-y-4">
          <p className="text-sm text-slate-700">
            A person decides every hold. Your name and note are saved in the history.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-600">
              Your name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={FIELD}
              />
            </label>
            <label className="block text-xs font-medium text-slate-600 sm:col-span-2">
              Note
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                placeholder="Why are you making this decision?"
                className={FIELD}
              />
            </label>
          </div>

          {fraud ? (
            <label className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={verified}
                onChange={(event) => setVerified(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-red-600"
              />
              <span>
                I verified the bank details by phone, on the number on file and not one printed on
                the invoice. Needed before approving a fraud risk.
              </span>
            </label>
          ) : null}

          {failed.length > 0 ? (
            <p className="rounded-xl bg-accent-50 p-3 text-sm text-slate-700">
              Approving overrides {failed.map((check) => check.code).join(', ')}. The override, your
              name and your note are recorded.
            </p>
          ) : null}

          {error ? <ErrorBox message={error} /> : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canApprove}
              onClick={() => void decide('APPROVE')}
              className="btn btn-primary"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={!canOther}
              onClick={() => void decide('REQUEST_CORRECTION')}
              className="btn btn-secondary"
            >
              Request correction
            </button>
            <button
              type="button"
              disabled={!canOther}
              onClick={() => void decide('REJECT')}
              className="btn btn-danger"
            >
              Reject
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Approve marks it ready for payment. Request correction asks the vendor for a new
            invoice. Reject means it must not be paid.
          </p>
        </section>
      ) : null}

      {invoice.reviews.length > 0 ? (
        <section aria-label="Earlier decisions">
          <h3 className="text-sm font-semibold text-slate-900">Earlier decisions</h3>
          <ul className="mt-2 space-y-2">
            {invoice.reviews.map((review) => (
              <li
                key={review.at}
                className="rounded-xl border border-slate-200 bg-surface p-3 text-sm"
              >
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">
                    {ACTION_LABEL[review.action] ?? review.action}
                  </span>
                  <span className="text-slate-500">
                    by {review.reviewerName}, {formatTime(review.at)}
                  </span>
                  {review.override ? (
                    <span className="badge bg-accent-100 text-accent-700">Override recorded</span>
                  ) : null}
                  {review.verifiedByPhone ? (
                    <span className="badge bg-slate-100 text-slate-700">Verified by phone</span>
                  ) : null}
                </p>
                <p className="mt-1 text-slate-700">{review.note}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!open && invoice.reviews.length === 0 ? (
        <p className="text-sm text-slate-500">This invoice does not need a decision.</p>
      ) : null}
    </div>
  );
}
