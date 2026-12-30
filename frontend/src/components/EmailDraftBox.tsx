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
    <div className="rounded-lg border border-slate-200 bg-surface">
      {draft.audience === 'INTERNAL' ? (
        <p className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-red-700">
          Internal note. Do not send this to the vendor.
        </p>
      ) : null}
      <div className="space-y-1 border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        {draft.to !== null ? (
          <p className="text-slate-700">
            To: <span className="font-medium">{draft.to}</span> (email on file)
          </p>
        ) : null}
        <p className="font-semibold text-slate-900">Subject: {draft.subject}</p>
      </div>
      <pre className="px-4 py-3 font-sans text-sm whitespace-pre-wrap text-slate-700">
        {draft.body}
      </pre>
      <div className="border-t border-slate-200 px-4 py-3">
        <button type="button" onClick={() => void copy()} className="btn btn-primary btn-sm">
          {copied ? 'Copied' : 'Copy email'}
        </button>
      </div>
    </div>
  );
}
