import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import RunsPage from '../src/app/runs/page';
import type { Invoice } from '../src/lib/types';
import { emptyDashboard, fetchState } from './setup';

/**
 * Builds a decided invoice for the dashboard list.
 */
function invoice(index: number, overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: `inv-${index}`,
    batchId: 'batch-1',
    fileName: `file-${index}.pdf`,
    fileSizeBytes: 10,
    sequence: index,
    submitterName: 'Asha Rao',
    submitterEmail: 'asha@company.example',
    createdAt: '2026-12-29T10:00:00.000Z',
    status: 'DECIDED',
    decision: 'APPROVE',
    reason: 'All 15 checks passed.',
    nextAction: 'Ready for payment.',
    fields: {
      documentType: 'TAX_INVOICE',
      vendorName: 'Nimbus Office Supplies',
      gstin: null,
      invoiceNumber: `NOS-${index}`,
      invoiceDate: '2026-12-10',
      poNumber: 'PO-1001',
      lineItems: [],
      subtotal: null,
      delivery: null,
      packing: null,
      otherCharges: null,
      discount: null,
      tax: null,
      total: 5900000,
      currency: 'INR',
      bankAccount: null,
      ifsc: null,
    },
    evidence: null,
    extractionSource: 'AI',
    hasTextLayer: true,
    stages: [],
    checks: [],
    reviews: [],
    audit: [],
    ...overrides,
  };
}

const summary = {
  totalInvoices: 20,
  pending: 2,
  byDecision: { APPROVE: 4, HOLD: 13, REJECT: 3, CORRECTION_REQUESTED: 0 },
  amountOnHoldPaise: 22543900,
  fraudHolds: 2,
  batches: 3,
};

/**
 * Opens the All invoices tab of the dashboard.
 */
async function openInvoices(): Promise<void> {
  render(<RunsPage />);
  fireEvent.click(await screen.findByRole('tab', { name: /All invoices/ }));
}

describe('Dashboard totals', () => {
  beforeEach(() => {
    fetchState.runs = [];
    fetchState.invoices = [];
    fetchState.invoiceUrls = [];
    fetchState.dashboard = emptyDashboard;
  });

  afterEach(() => {
    cleanup();
  });

  test('shows the counts across all invoices and the amount on hold in rupees', async () => {
    fetchState.dashboard = summary;

    render(<RunsPage />);

    const totals = await screen.findByRole('region', { name: 'Totals' });
    await waitFor(() => expect(within(totals).getByText('20')).toBeTruthy());
    expect(within(totals).getByText('3 runs, 2 pending')).toBeTruthy();
    expect(within(totals).getByText('4')).toBeTruthy();
    expect(within(totals).getByText('13')).toBeTruthy();
    expect(within(totals).getByText('\u20B92,25,439.00')).toBeTruthy();
    expect(within(totals).getByText('Fraud risk')).toBeTruthy();
    expect(within(totals).getByText('2')).toBeTruthy();
  });

  test('is titled Dashboard and goes back to Upload', async () => {
    render(<RunsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy();
    expect(
      (await screen.findByRole('link', { name: /Previous Upload/ })).getAttribute('href'),
    ).toBe('/upload');
  });
});

describe('Dashboard invoice list', () => {
  beforeEach(() => {
    fetchState.runs = [];
    fetchState.dashboard = emptyDashboard;
    fetchState.invoices = [
      invoice(1),
      invoice(2, { decision: 'HOLD' }),
      invoice(3, { decision: 'REJECT' }),
    ];
    fetchState.invoiceUrls = [];
  });

  afterEach(() => {
    cleanup();
  });

  test('lists uploaded invoices with number, vendor, total in rupees and decision', async () => {
    await openInvoices();

    const link = await screen.findByRole('link', { name: /NOS-1/ });
    expect(link.getAttribute('href')).toBe('/invoices/inv-1');
    expect(within(link).getByText('Nimbus Office Supplies - file-1.pdf')).toBeTruthy();
    expect(within(link).getByText('\u20B959,000.00')).toBeTruthy();
    expect(within(link).getByText('Approve')).toBeTruthy();
    expect(await screen.findByText('Showing 3 of 3 invoices')).toBeTruthy();
    expect(fetchState.invoiceUrls[0]).toContain('uploaded=true');
  });

  test('searches after you stop typing', async () => {
    await openInvoices();
    await screen.findByRole('link', { name: /NOS-1/ });

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'kaveri' } });

    await waitFor(
      () => expect(fetchState.invoiceUrls.some((url) => url.includes('search=kaveri'))).toBe(true),
      { timeout: 2000 },
    );
  });

  test('filters by decision and marks the active filter', async () => {
    await openInvoices();
    await screen.findByRole('link', { name: /NOS-1/ });

    const hold = screen.getByRole('button', { name: 'Hold' });
    fireEvent.click(hold);

    expect(hold.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('false');
    await waitFor(() =>
      expect(fetchState.invoiceUrls.some((url) => url.includes('decision=HOLD'))).toBe(true),
    );
  });

  test('says when nothing matches and clears the filters', async () => {
    fetchState.invoices = [];
    await openInvoices();

    expect(await screen.findByText('No invoices yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Upload invoices' }).getAttribute('href')).toBe(
      '/upload',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('No invoices match')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(await screen.findByText('No invoices yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('loads the next page when you ask for more', async () => {
    fetchState.invoices = Array.from({ length: 25 }, (_, index) => invoice(index + 1));
    await openInvoices();

    expect(await screen.findByText('Showing 20 of 25 invoices')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('Showing 25 of 25 invoices')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(fetchState.invoiceUrls.some((url) => url.includes('page=2'))).toBe(true);
  });
});
