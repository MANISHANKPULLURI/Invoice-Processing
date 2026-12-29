'use client';

import { listBatches } from '../lib/api';
import type { BatchSummary } from '../lib/types';
import { usePolling, type PollState } from './usePolling';

const POLL_MS = 3000;

/**
 * Never stops polling, so the run list stays current on every screen.
 */
function neverDone(): boolean {
  return false;
}

/**
 * Polls the list of past runs every 3 seconds.
 */
export function useRuns(): PollState<BatchSummary[]> {
  return usePolling(listBatches, neverDone, POLL_MS);
}
