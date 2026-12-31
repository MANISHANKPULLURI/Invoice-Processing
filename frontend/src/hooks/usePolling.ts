'use client';

import { useCallback, useEffect, useState } from 'react';

export interface PollState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Fetches data once and then repeats every interval until the stop test passes.
 */
export function usePolling<T>(
  load: () => Promise<T>,
  isDone: (data: T) => boolean,
  intervalMs: number,
  initialData: T | null = null,
): PollState<T> {
  const [data, setData] = useState<T | null>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(initialData === null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    /**
     * Loads once and schedules the next load while the data is unfinished.
     */
    async function run(): Promise<void> {
      try {
        const next = await load();
        if (!active) {
          return;
        }
        setData(next);
        setError(null);
        setLoading(false);
        if (!isDone(next)) {
          timer = setTimeout(() => void run(), intervalMs);
        }
      } catch (cause) {
        if (!active) {
          return;
        }
        setError(cause instanceof Error ? cause.message : 'Something went wrong.');
        setLoading(false);
        timer = setTimeout(() => void run(), intervalMs * 2);
      }
    }

    void run();
    return () => {
      active = false;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [load, isDone, intervalMs, tick]);

  const reload = useCallback(() => {
    setLoading(true);
    setTick((value) => value + 1);
  }, []);

  return { data, error, loading, reload };
}
