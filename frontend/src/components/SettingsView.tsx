'use client';

import { useEffect, useState } from 'react';
import { getSettings, resetDemo, saveSettings } from '../lib/api';
import { formatPaise } from '../lib/format';
import { ErrorBox, Loading } from './StatusMessage';

const FIELD =
  'mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm focus:border-accent-500 focus:ring-2 focus:ring-accent-500/30 focus:outline-none';

/**
 * Turns whole rupees typed by a person into integer paise, or null when it is not a whole number.
 */
export function rupeesToPaise(text: string): number | null {
  return /^\d{1,12}$/.test(text.trim()) ? Number(text.trim()) * 100 : null;
}

/**
 * Turns a percent with at most two decimals into a number, or null when it is invalid or above 100.
 */
export function parsePercent(text: string): number | null {
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text.trim())) {
    return null;
  }
  const value = Number(text.trim());
  return value <= 100 ? value : null;
}

/**
 * Lets a person change the PO tolerance and the approval limit, and reset the demo data.
 */
export function SettingsView() {
  const [percent, setPercent] = useState('');
  const [cap, setCap] = useState('');
  const [limit, setLimit] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  /**
   * Puts saved settings into the form fields.
   */
  function fill(settings: {
    tolerancePercent: number;
    toleranceCapPaise: number;
    approvalLimitPaise: number;
  }): void {
    setPercent(String(settings.tolerancePercent));
    setCap(String(settings.toleranceCapPaise / 100));
    setLimit(String(settings.approvalLimitPaise / 100));
  }

  useEffect(() => {
    getSettings()
      .then((settings) => {
        fill(settings);
        setLoaded(true);
      })
      .catch((cause: unknown) =>
        setLoadError(cause instanceof Error ? cause.message : 'Could not load settings.'),
      );
  }, []);

  const parsedPercent = parsePercent(percent);
  const parsedCap = rupeesToPaise(cap);
  const parsedLimit = rupeesToPaise(limit);
  const valid =
    parsedPercent !== null && parsedCap !== null && parsedLimit !== null && parsedLimit > 0;

  /**
   * Saves the form values.
   */
  async function save(): Promise<void> {
    if (parsedPercent === null || parsedCap === null || parsedLimit === null) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await saveSettings({
        tolerancePercent: parsedPercent,
        toleranceCapPaise: parsedCap,
        approvalLimitPaise: parsedLimit,
      });
      fill(saved);
      setMessage('Saved. New checks use these values. Invoices already decided are not changed.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save settings.');
    } finally {
      setBusy(false);
    }
  }

  /**
   * Clears uploads and restores the seed data.
   */
  async function reset(): Promise<void> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await resetDemo();
      fill(await getSettings());
      setConfirmReset(false);
      setMessage('Demo data reset. All uploads are cleared and the seed data is back.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reset the demo data.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4">
      <div className="shrink-0">
        <h1 className="page-title text-2xl font-semibold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="text-sm text-slate-600">
          These limits are in rupees and apply to rupee invoices checked from now on. Invoices in
          other currencies are not compared with them and are left for a person to decide.
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loadError ? <ErrorBox message={loadError} /> : null}
        {!loaded && !loadError ? <Loading label="Loading settings..." /> : null}
        {loaded ? (
          <div className="grid gap-4">
            <section
              aria-label="Limits"
              className="rounded-xl border border-slate-200 bg-surface p-4"
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-slate-600">
                  Tolerance (percent of PO total)
                  <input
                    value={percent}
                    onChange={(event) => setPercent(event.target.value)}
                    inputMode="decimal"
                    className={FIELD}
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  Tolerance cap (rupees)
                  <input
                    value={cap}
                    onChange={(event) => setCap(event.target.value)}
                    inputMode="numeric"
                    className={FIELD}
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  Approval limit (rupees)
                  <input
                    value={limit}
                    onChange={(event) => setLimit(event.target.value)}
                    inputMode="numeric"
                    className={FIELD}
                  />
                </label>
              </div>
              <p className="mt-3 text-sm text-slate-600">
                The tolerance is the lower of the percent and the cap, added to a PO total before
                OVER_PO_LIMIT fails.
                {parsedCap !== null ? ` Cap: ${formatPaise(parsedCap)}.` : ''} An invoice above the
                approval limit goes to a manager. A total equal to the limit passes.
              </p>
              {!valid ? (
                <p className="mt-2 text-xs text-red-700">
                  Use a percent from 0 to 100 and whole rupees. The approval limit must be above
                  zero.
                </p>
              ) : null}
              <button
                type="button"
                disabled={!valid || busy}
                onClick={() => void save()}
                className="btn btn-primary mt-4"
              >
                Save settings
              </button>
            </section>

            <section
              aria-label="Demo data"
              className="rounded-xl border border-slate-200 bg-surface p-4"
            >
              <h2 className="text-sm font-semibold text-slate-900">Demo data</h2>
              <p className="mt-1 text-sm text-slate-600">
                Removes every uploaded invoice and run, and restores the 5 vendors, 5 purchase
                orders and 2 approved invoices. Settings go back to their defaults.
              </p>
              {confirmReset ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void reset()}
                    className="btn btn-danger"
                  >
                    Yes, reset everything
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="btn btn-secondary mt-3"
                >
                  Reset demo data
                </button>
              )}
            </section>

            {message ? (
              <p role="status" className="rounded-xl bg-accent-50 p-3 text-sm text-slate-800">
                {message}
              </p>
            ) : null}
            {error ? <ErrorBox message={error} /> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
