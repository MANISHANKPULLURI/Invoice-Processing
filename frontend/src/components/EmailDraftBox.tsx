'use client';

import { useState } from 'react';
import type { EmailDraft } from '../lib/email';

/**
 * Shows an email draft with a copy button.
 */
export function EmailDraftBox({ draft }: { draft: EmailDraft }) {
  const [copied, setCopied] = useState(false);

  /**
   * Copies the draft subject and body to the clipboard.
   */
  async function copy(): Promise<void> {
    const recipient = draft.to === null ? '' : `To: ${draft.to}\n`;
    await navigator.clipboard.writeText(`${recipient}Subject: ${draft.subject}\n\n${draft.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      {draft.to !== null ? (
        <p className="text-sm text-slate-700">
          To: <span className="font-medium">{draft.to}</span> (email on file)
        </p>
      ) : null}
      <p className="text-sm font-semibold text-slate-900">Subject: {draft.subject}</p>
      <pre className="mt-2 font-sans text-sm whitespace-pre-wrap text-slate-700">{draft.body}</pre>
      <button
        type="button"
        onClick={() => void copy()}
        className="mt-3 rounded-md border border-brand-700 px-3 py-1.5 text-sm font-semibold text-brand-800 hover:bg-brand-50 focus:ring-2 focus:ring-brand-600 focus:outline-none"
      >
        {copied ? 'Copied' : 'Copy email'}
      </button>
    </div>
  );
}
