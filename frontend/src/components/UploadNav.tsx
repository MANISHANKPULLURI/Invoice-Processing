'use client';

import { useRuns } from '../hooks/useRuns';
import { PageNav } from './PageNav';

/**
 * Shows Previous (home) and Next (your runs) under the upload form.
 */
export function UploadNav() {
  const { data } = useRuns();
  const latest = data?.[0];
  let hint = 'History of your runs';
  if (latest) {
    hint = latest.complete
      ? `Latest: ${latest.totalInvoices} invoices, complete`
      : `Latest: ${latest.decided} of ${latest.totalInvoices} done`;
  }
  return (
    <PageNav
      prev={{ href: '/', label: 'Home', hint: 'How it works' }}
      next={{ href: '/runs', label: 'Your runs', hint }}
    />
  );
}
