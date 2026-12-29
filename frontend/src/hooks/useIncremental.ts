'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Shows a long list a page at a time, loading the next page when the end marker scrolls into view.
 */
export function useIncremental(
  total: number,
  pageSize = 15,
): { visible: number; sentinel: RefObject<HTMLDivElement | null>; hasMore: boolean } {
  const [count, setCount] = useState(pageSize);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const observable = typeof IntersectionObserver !== 'undefined';

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !observable) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setCount((current) => Math.min(current + pageSize, total));
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [total, pageSize, count, observable]);

  const visible = observable ? Math.min(count, total) : total;
  return { visible, sentinel, hasMore: visible < total };
}
