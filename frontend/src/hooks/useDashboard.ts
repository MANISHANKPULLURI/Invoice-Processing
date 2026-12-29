'use client';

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
 * Polls the dashboard counts every 4 seconds.
 */
export function useDashboard(): PollState<DashboardSummary> {
  return usePolling(getDashboard, neverDone, 4000);
}
