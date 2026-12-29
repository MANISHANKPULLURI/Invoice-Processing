'use client';

import { useRuns } from '../hooks/useRuns';
import { PageNav } from './PageNav';

/**
 * Shows Previous (upload) and Next (your latest run, when there is one) under the runs list.
 */
export function RunsNav() {
  const { data } = useRuns();
  const latest = data?.[0];
  return (
    <PageNav
      prev={{ href: '/upload', label: 'Upload', hint: 'Add more invoices' }}
      next={
        latest
          ? {
              href: `/runs/${latest.id}`,
              label: 'Latest run',
              hint: latest.complete
                ? `${latest.totalInvoices} invoices, complete`
                : `${latest.decided} of ${latest.totalInvoices} done`,
            }
          : null
      }
    />
  );
}
