import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import RunsPage from '../src/app/runs/page';
import type { Invoice } from '../src/lib/types';
import { emptyDashboard, fetchState } from './setup';

/**
 * Moves the test browser to a real address, so the page can rewrite it.
 */
function visit(path: string): void {
  (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL(
    `http://localhost${path}`,
  );
}

beforeEach(() => {
  visit('/runs');
});

afterAll(() => {
  (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL(
    'about:blank',
  );
});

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
  amountsOnHold: [{ currency: 'INR', amount: 22543900 }],
  fraudHolds: 2,
  batches: 3,
  currencies: ['INR', 'USD'],
  findings: [
    { code: 'OVER_PO_LIMIT', invoices: 6, amounts: [{ currency: 'INR', amount: 9000000 }] },
    { code: 'BANK_MISMATCH', invoices: 2, amounts: [{ currency: 'INR', amount: 1650000 }] },
  ],
  vendorsAtRisk: [
    {
      vendor: 'Deccan Facility Care',
      invoices: 4,
      amounts: [{ currency: 'INR', amount: 7000000 }],
    },
    {
      vendor: 'Sahyadri Industrial Tools',
      invoices: 2,
      amounts: [{ currency: 'INR', amount: 1650000 }],
    },
  ],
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
    fetchState.runDashboard = emptyDashboard;
    fetchState.dashboardUrls = [];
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

const runOne = {
  id: 'run-1',
  submitterName: 'Asha Rao',
  submitterEmail: 'asha@company.example',
  createdAt: '2026-12-29T10:00:00.000Z',
  totalInvoices: 4,
  decided: 4,
  pending: 0,
  approved: 1,
  held: 2,
  rejected: 1,
  amountsOnHold: [{ currency: 'INR', amount: 590000 }],
  complete: true,
};

describe('Dashboard run selection', () => {
  beforeEach(() => {
    fetchState.runs = [runOne];
    fetchState.dashboard = summary;
    fetchState.runDashboard = {
      totalInvoices: 4,
      pending: 0,
      byDecision: { APPROVE: 1, HOLD: 2, REJECT: 1, CORRECTION_REQUESTED: 0 },
      amountsOnHold: [{ currency: 'INR', amount: 590000 }],
      fraudHolds: 0,
      batches: 1,
      findings: [
        { code: 'DUPLICATE', invoices: 1, amounts: [{ currency: 'INR', amount: 590000 }] },
      ],
      vendorsAtRisk: [],
    };
    fetchState.invoices = [];
    fetchState.invoiceUrls = [];
    fetchState.dashboardUrls = [];
  });

  afterEach(() => {
    cleanup();
  });

  test("pressing a run shows that run's figures and pressing it again shows all runs", async () => {
    render(<RunsPage />);

    const totals = await screen.findByRole('region', { name: 'Totals' });
    await waitFor(() => expect(within(totals).getByText('20')).toBeTruthy());

    fireEvent.click(
      await screen.findByRole('button', { name: /Show figures for the run from Asha/ }),
    );

    await waitFor(() => expect(within(totals).getByText('\u20B95,900.00')).toBeTruthy());
    expect(fetchState.dashboardUrls.some((url) => url.includes('batchIds=run-1'))).toBe(true);
    expect(screen.getByText(/Showing figures for the run from Asha Rao/)).toBeTruthy();
    expect(window.location.pathname).not.toContain('/runs/run-1');

    fireEvent.click(screen.getByRole('button', { name: 'Show all runs' }));

    await waitFor(() => expect(within(totals).getByText('20')).toBeTruthy());
    expect(screen.queryByText(/Showing figures for the run/)).toBeNull();
  });

  test('View results opens the run and the invoice list follows the selected run', async () => {
    render(<RunsPage />);

    const view = await screen.findByRole('link', { name: /View results of the run from Asha/ });
    expect(view.getAttribute('href')).toBe('/runs/run-1');

    fireEvent.click(
      await screen.findByRole('button', { name: /Show figures for the run from Asha/ }),
    );
    fireEvent.click(screen.getByRole('tab', { name: /All invoices/ }));

    await waitFor(() =>
      expect(fetchState.invoiceUrls.some((url) => url.includes('batchIds=run-1'))).toBe(true),
    );
  });
});

describe('Dashboard selection is cleared by a click on plain space', () => {
  beforeEach(() => {
    fetchState.runs = [runOne];
    fetchState.dashboard = summary;
    fetchState.runDashboard = summary;
    fetchState.invoices = [];
    fetchState.invoiceUrls = [];
    fetchState.dashboardUrls = [];
  });

  afterEach(() => {
    cleanup();
  });

  test('a plain click clears the run on the runs list, but keeps it on the other tabs', async () => {
    render(<RunsPage />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Show figures for the run from Asha/ }),
    );
    expect(await screen.findByText(/Showing figures for the run from Asha Rao/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /All invoices/ }));
    fireEvent.click(screen.getByRole('heading', { level: 1, name: 'Dashboard' }));
    expect(screen.getByText(/Showing figures for the run from Asha Rao/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Runs/ }));
    fireEvent.click(screen.getByRole('heading', { level: 1, name: 'Dashboard' }));
    await waitFor(() => expect(screen.queryByText(/Showing figures for the run/)).toBeNull());
  });
});

describe('Dashboard with rupee and dollar invoices together', () => {
  beforeEach(() => {
    fetchState.runs = [];
    fetchState.dashboard = {
      ...summary,
      amountsOnHold: [
        { currency: 'INR', amount: 15930000 },
        { currency: 'USD', amount: 240000 },
      ],
    };
    fetchState.invoices = [];
  });

  afterEach(() => {
    cleanup();
  });

  test('shows each currency separately on the on-hold tile, never one summed number', async () => {
    render(<RunsPage />);

    const totals = await screen.findByRole('region', { name: 'Totals' });
    await waitFor(() =>
      expect(within(totals).getByText('\u20B91,59,300.00 + $2,400.00')).toBeTruthy(),
    );
  });
});

describe('Dashboard findings', () => {
  beforeEach(() => {
    fetchState.runs = [];
    fetchState.dashboard = summary;
    fetchState.runDashboard = summary;
    fetchState.invoices = [];
    fetchState.dashboardUrls = [];
  });

  afterEach(() => {
    cleanup();
  });

  test('ranks the rules that held the most invoices with the money behind them, and the vendors', async () => {
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));

    const rules = await screen.findByRole('region', { name: 'Findings by rule' });
    expect(within(rules).getByText('OVER_PO_LIMIT')).toBeTruthy();
    expect(within(rules).getByText('6 invoices')).toBeTruthy();
    expect(within(rules).getByText('\u20B990,000.00')).toBeTruthy();
    expect(within(rules).getByText('2 invoices')).toBeTruthy();
    const vendors = screen.getByRole('region', { name: 'Vendors at risk' });
    expect(within(vendors).getByText('Deccan Facility Care')).toBeTruthy();
    expect(within(vendors).getByText('4 invoices')).toBeTruthy();
  });

  test('says so when nothing is held or rejected', async () => {
    fetchState.dashboard = { ...summary, findings: [], vendorsAtRisk: [] };
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));

    expect(await screen.findByText('No findings')).toBeTruthy();
  });

  test('draws a pie chart and a bar chart of findings with legends', async () => {
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));

    const pie = await screen.findByRole('region', { name: 'Share of findings by rule' });
    expect(within(pie).getByRole('img', { name: /Pie chart of findings by rule/ })).toBeTruthy();
    expect(within(pie).getByText('75%')).toBeTruthy();
    expect(within(pie).getByText('25%')).toBeTruthy();
    const bars = screen.getByRole('region', { name: 'Invoices per rule chart' });
    expect(within(bars).getByRole('list', { name: 'Bar chart of invoices per rule' })).toBeTruthy();
    expect(within(bars).getByText('6 invoices')).toBeTruthy();
  });

  test('sends the chosen outcome and currency to the server and clears them again', async () => {
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Outcome' }));
    expect(screen.getByRole('listbox', { name: 'Outcome' })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'Rejected' }));
    expect(screen.queryByRole('listbox', { name: 'Outcome' })).toBeNull();
    await waitFor(() =>
      expect(fetchState.dashboardUrls.some((url) => url.includes('decision=REJECT'))).toBe(true),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Currency' }));
    fireEvent.click(screen.getByRole('option', { name: 'USD' }));
    await waitFor(() =>
      expect(
        fetchState.dashboardUrls.some(
          (url) => url.includes('decision=REJECT') && url.includes('currency=USD'),
        ),
      ).toBe(true),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Outcome' }).textContent).toContain('All outcomes'),
    );
    expect(screen.getByRole('button', { name: 'Currency' }).textContent).toContain(
      'All currencies',
    );
  });

  test('closes an open dropdown with Escape and picks with the keyboard', async () => {
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));
    const trigger = await screen.findByRole('button', { name: 'Outcome' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox', { name: 'Outcome' })).toBeTruthy();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.textContent).toContain('Held');
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: 'Outcome' })).toBeNull();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(screen.getByRole('listbox', { name: 'Outcome' })).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('listbox', { name: 'Outcome' })).toBeNull();
  });

  test('lets a past run be chosen for the charts and follows the dashboard selection', async () => {
    fetchState.runs = [runOne];
    fetchState.runDashboard = {
      totalInvoices: 4,
      pending: 0,
      byDecision: { APPROVE: 1, HOLD: 2, REJECT: 1, CORRECTION_REQUESTED: 0 },
      amountsOnHold: [{ currency: 'INR', amount: 590000 }],
      fraudHolds: 0,
      batches: 1,
      currencies: ['INR'],
      findings: [
        { code: 'DUPLICATE', invoices: 1, amounts: [{ currency: 'INR', amount: 590000 }] },
      ],
      vendorsAtRisk: [],
    };
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Choose runs' }));
    const pick = await screen.findByRole('checkbox', { name: /Asha Rao/ });
    fireEvent.click(pick);

    await waitFor(() =>
      expect(fetchState.dashboardUrls.some((url) => url.includes('batchIds=run-1'))).toBe(true),
    );
    const rules = await screen.findByRole('region', { name: 'Findings by rule' });
    await waitFor(() => expect(within(rules).getByText('DUPLICATE')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Choose runs' }).textContent).toContain(
      'Run from Asha Rao',
    );
    expect(screen.getByText(/Showing figures for the run from Asha Rao/)).toBeTruthy();
  });

  test('shows run names, emails and lets several runs be charted together', async () => {
    const runTwo = {
      ...runOne,
      id: 'run-2',
      name: 'Month end import',
      submitterName: 'Meera Nair',
      submitterEmail: 'meera@company.example',
    };
    fetchState.runs = [runOne, runTwo];
    fetchState.runDashboard = {
      totalInvoices: 4,
      pending: 0,
      byDecision: { APPROVE: 1, HOLD: 2, REJECT: 1, CORRECTION_REQUESTED: 0 },
      amountsOnHold: [{ currency: 'INR', amount: 590000 }],
      fraudHolds: 0,
      batches: 1,
      currencies: ['INR'],
      findings: [
        { code: 'DUPLICATE', invoices: 1, amounts: [{ currency: 'INR', amount: 590000 }] },
      ],
      vendorsAtRisk: [],
    };
    render(<RunsPage />);

    expect(await screen.findByText('Month end import')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Findings' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Choose runs' }));
    expect(screen.getByText(/meera@company.example/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Asha Rao/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Meera Nair/ }));

    await waitFor(() =>
      expect(fetchState.dashboardUrls.some((url) => url.includes('batchIds=run-1%2Crun-2'))).toBe(
        true,
      ),
    );
    expect(screen.getByRole('button', { name: 'Choose runs' }).textContent).toContain('2 runs');
  });

  test('says when the filters match nothing and keeps the filters visible', async () => {
    render(<RunsPage />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Findings' }));
    expect(await screen.findByRole('region', { name: 'Share of findings by rule' })).toBeTruthy();
    fetchState.dashboard = { ...summary, findings: [], vendorsAtRisk: [] };
    fireEvent.click(screen.getByRole('button', { name: 'Outcome' }));
    fireEvent.click(screen.getByRole('option', { name: 'Rejected' }));

    expect(await screen.findByText('No findings match these filters')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Outcome' }).textContent).toContain('Rejected');
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
  });
});

describe('Dashboard after a refresh', () => {
  beforeEach(() => {
    fetchState.runs = [runOne];
    fetchState.dashboard = summary;
    fetchState.runDashboard = {
      totalInvoices: 4,
      pending: 0,
      byDecision: { APPROVE: 1, HOLD: 2, REJECT: 1, CORRECTION_REQUESTED: 0 },
      amountsOnHold: [{ currency: 'INR', amount: 590000 }],
      fraudHolds: 0,
      batches: 1,
      currencies: ['INR', 'USD'],
      findings: [
        { code: 'DUPLICATE', invoices: 1, amounts: [{ currency: 'INR', amount: 590000 }] },
      ],
      vendorsAtRisk: [],
    };
    fetchState.dashboardUrls = [];
    visit('/runs?tab=insights&run=run-1&decision=REJECT&currency=USD');
  });

  afterEach(() => {
    cleanup();
    visit('/runs');
  });

  test('stays on the same tab, run and filters from the address', async () => {
    render(<RunsPage />);

    expect(await screen.findByRole('tab', { name: 'Findings' })).toBeTruthy();
    await waitFor(() =>
      expect(
        fetchState.dashboardUrls.some(
          (url) =>
            url.includes('batchIds=run-1') &&
            url.includes('decision=REJECT') &&
            url.includes('currency=USD'),
        ),
      ).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Outcome' }).textContent).toContain('Rejected');
    expect(screen.getByRole('button', { name: 'Currency' }).textContent).toContain('USD');
    expect(screen.getByText(/Showing figures for the run from Asha Rao/)).toBeTruthy();
  });

  test('keeps the chosen run after leaving the page and coming back without it in the address', async () => {
    visit('/runs');
    const first = render(<RunsPage />);
    fireEvent.click(
      await screen.findByRole('button', { name: /Show figures for the run from Asha Rao/ }),
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Findings' }));
    await waitFor(() => expect(window.location.search).toContain('runs=run-1'));
    first.unmount();
    visit('/runs');
    fetchState.dashboardUrls = [];

    render(<RunsPage />);

    expect(await screen.findByText(/Showing figures for the run from Asha Rao/)).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Findings' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    await waitFor(() => expect(fetchState.dashboardUrls.length).toBeGreaterThan(1));
    expect(fetchState.dashboardUrls.every((url) => url.includes('batchIds=run-1'))).toBe(true);
  });

  test('writes the chosen tab and run into the address so refresh keeps them', async () => {
    visit('/runs');
    render(<RunsPage />);

    fireEvent.click(
      await screen.findByRole('button', { name: /Show figures for the run from Asha Rao/ }),
    );
    await waitFor(() => expect(window.location.search).toContain('runs=run-1'));
    fireEvent.click(screen.getByRole('tab', { name: 'All invoices' }));
    await waitFor(() => expect(window.location.search).toContain('tab=invoices'));
  });
});
