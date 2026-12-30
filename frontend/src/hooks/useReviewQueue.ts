'use client';

import { getReviewQueue } from '../lib/api';
import type { ReviewQueue } from '../lib/types';
import { usePolling, type PollState } from './usePolling';

/**
 * Never stops polling, so new holds appear without a refresh.
 */
function neverDone(): boolean {
  return false;
}

/**
 * Polls the review queue every 4 seconds.
 */
export function useReviewQueue(): PollState<ReviewQueue> {
  return usePolling(getReviewQueue, neverDone, 4000);
}
