'use client';

import { useRuns } from '../hooks/useRuns';
import { PageNav } from './PageNav';

/**
 * Shows Previous (home) and Next (your latest run, when there is one) under the upload form.
 */
export function UploadNav() {
  const { data } = useRuns();
  const latest = data?.[0];
  return (
    <PageNav
      prev={{ href: '/', label: 'Home', hint: 'How it works' }}
      next={
        latest
          ? {
              href: `/runs/${latest.id}`,
              label: 'Your latest run',
              hint: latest.complete
                ? `${latest.totalInvoices} invoices, complete`
                : `${latest.decided} of ${latest.totalInvoices} done`,
            }
          : null
      }
    />
  );
}
