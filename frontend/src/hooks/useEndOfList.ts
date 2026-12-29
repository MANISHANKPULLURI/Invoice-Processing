'use client';

import { useEffect, useRef, type RefObject } from 'react';

/**
 * Calls back when the marker at the end of a scrolling list comes into view.
 */
export function useEndOfList(
  onReach: () => void,
  enabled: boolean,
): RefObject<HTMLLIElement | null> {
  const marker = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    const node = marker.current;
    if (!enabled || !node || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onReach();
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [onReach, enabled]);
  return marker;
}
