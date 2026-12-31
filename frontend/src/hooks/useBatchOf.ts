'use client';

import { useCallback } from 'react';
import { getBatch } from '../lib/api';
import { cachedBatch, rememberBatch } from '../lib/batch-cache';
import type { BatchDetail } from '../lib/types';
import { usePolling, type PollState } from './usePolling';

/**
 * Checks whether the batch has been loaded.
 */
function loaded(batch: BatchDetail | null): boolean {
  return batch !== null;
}

/**
 * Loads the batch an invoice belongs to, once its id is known, so neighbouring invoices can be linked.
 */
export function useBatchOf(batchId: string | null): PollState<BatchDetail | null> {
  const load = useCallback(async () => {
    if (batchId === null) {
      return null;
    }
    const batch = await getBatch(batchId);
    rememberBatch(batch);
    return batch;
  }, [batchId]);
  return usePolling(load, loaded, 1500, batchId === null ? null : cachedBatch(batchId));
}
