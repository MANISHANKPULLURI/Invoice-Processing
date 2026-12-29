'use client';

import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

/**
 * Subscribes to changes of stored text from this tab and from other tabs.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/**
 * Keeps a text value in local storage so it survives a page refresh.
 */
export function useStoredText(key: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key) ?? '',
    () => '',
  );
  const setValue = useCallback(
    (next: string) => {
      window.localStorage.setItem(key, next);
      for (const listener of listeners) {
        listener();
      }
    },
    [key],
  );
  return [value, setValue];
}
