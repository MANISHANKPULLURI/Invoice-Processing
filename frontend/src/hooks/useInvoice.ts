'use client';

import { useCallback } from 'react';
import { getInvoice } from '../lib/api';
import type { Invoice } from '../lib/types';
import { usePolling, type PollState } from './usePolling';

const POLL_MS = 1500;

/**
 * Checks whether an invoice has finished processing.
 */
function invoiceDone(invoice: Invoice): boolean {
  return invoice.status === 'DECIDED';
}

/**
 * Loads an invoice and keeps polling until it is decided.
 */
export function useInvoice(invoiceId: string): PollState<Invoice> {
  const load = useCallback(() => getInvoice(invoiceId), [invoiceId]);
  return usePolling(load, invoiceDone, POLL_MS);
}
