'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { listInvoices, type InvoiceFilters } from '../lib/api';
import type { Invoice } from '../lib/types';

interface Feed {
  key: string;
  items: Invoice[];
  total: number;
  page: number;
  error: string | null;
}

export interface InvoiceFeed {
  items: Invoice[];
  total: number;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => void;
}

/**
 * Loads invoices a page at a time for a search and decision filter, appending as the list is scrolled.
 */
export function useInvoiceFeed(filters: InvoiceFilters): InvoiceFeed {
  const { search, decision } = filters;
  const ids = filters.batchIds.join(',');
  const key = `${search}|${decision}|${ids}`;
  const [feed, setFeed] = useState<Feed>({ key: '', items: [], total: 0, page: 0, error: null });
  const [loadingMore, setLoadingMore] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let active = true;
    listInvoices({ search, decision, batchIds: ids === '' ? [] : ids.split(',') }, 1)
      .then((result) => {
        if (active) {
          setFeed({ key, items: result.items, total: result.total, page: 1, error: null });
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          const message = cause instanceof Error ? cause.message : 'Could not load invoices.';
          setFeed({ key, items: [], total: 0, page: 0, error: message });
        }
      });
    return () => {
      active = false;
    };
  }, [key, search, decision, ids]);

  const current = feed.key === key;
  const items = current ? feed.items : [];
  const total = current ? feed.total : 0;
  const hasMore = current && feed.error === null && items.length < total;

  const loadMore = useCallback(() => {
    if (!hasMore || busy.current) {
      return;
    }
    busy.current = true;
    setLoadingMore(true);
    listInvoices({ search, decision, batchIds: ids === '' ? [] : ids.split(',') }, feed.page + 1)
      .then((result) => {
        setFeed((previous) =>
          previous.key === key
            ? {
                ...previous,
                items: [...previous.items, ...result.items],
                total: result.total,
                page: result.page,
              }
            : previous,
        );
      })
      .catch((cause: unknown) => {
        const message = cause instanceof Error ? cause.message : 'Could not load more invoices.';
        setFeed((previous) => (previous.key === key ? { ...previous, error: message } : previous));
      })
      .finally(() => {
        busy.current = false;
        setLoadingMore(false);
      });
  }, [hasMore, search, decision, ids, feed.page, key]);

  return {
    items,
    total,
    loading: !current,
    loadingMore,
    error: current ? feed.error : null,
    hasMore,
    loadMore,
  };
}
