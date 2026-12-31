'use client';

import { useCallback } from 'react';
import { getBatch } from '../lib/api';
import { cachedBatch, rememberBatch } from '../lib/batch-cache';
import type { BatchDetail } from '../lib/types';
import { usePolling, type PollState } from './usePolling';

const POLL_MS = 1500;

/**
 * Checks whether every invoice in a batch has a decision.
 */
function batchDone(batch: BatchDetail): boolean {
  return batch.progress.decided === batch.progress.total;
}

/**
 * Polls a batch every 1.5 seconds until all its invoices are decided.
 */
export function useBatch(batchId: string): PollState<BatchDetail> {
  const load = useCallback(async () => {
    const batch = await getBatch(batchId);
    rememberBatch(batch);
    return batch;
  }, [batchId]);
  return usePolling(load, batchDone, POLL_MS, cachedBatch(batchId));
}
