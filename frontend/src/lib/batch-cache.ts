import type { BatchDetail } from './types';

const cache = new Map<string, BatchDetail>();

/**
 * Returns the last loaded copy of a batch, so reopening a run shows it without a loading state.
 */
export function cachedBatch(batchId: string): BatchDetail | null {
  return cache.get(batchId) ?? null;
}

/**
 * Keeps the latest loaded copy of a batch in memory for the current page session.
 */
export function rememberBatch(batch: BatchDetail): void {
  cache.set(batch.id, batch);
}
