'use client';

import { useCallback } from 'react';
import { getDashboard } from '../lib/api';
import type { DashboardSummary } from '../lib/types';
import { usePolling, type PollState } from './usePolling';

/**
 * Never stops polling, so the counts stay current while runs are processing.
 */
function neverDone(): boolean {
  return false;
}

/**
 * Polls the dashboard counts every 4 seconds, for every run or for the selected one, with optional insight filters.
 */
export function useDashboard(
  batchId: string | null,
  decision = '',
  currency = '',
  batchIds: string[] = [],
): PollState<DashboardSummary> {
  const ids = batchIds.join(',');
  const load = useCallback(
    () => getDashboard(batchId, { decision, currency, batchIds: ids === '' ? [] : ids.split(',') }),
    [batchId, decision, currency, ids],
  );
  return usePolling(load, neverDone, 4000);
}
