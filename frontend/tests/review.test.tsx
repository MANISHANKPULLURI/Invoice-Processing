import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import RunsPage from '../src/app/runs/page';
import { InvoiceView } from '../src/components/InvoiceView';
import { ReviewPanel } from '../src/components/ReviewPanel';
import { ReviewQueueList } from '../src/components/ReviewQueueList';
import type { CheckResult, Invoice } from '../src/lib/types';
import { fetchState } from './setup';

const original = globalThis.fetch;

const bankFailure: CheckResult = {
  code: 'BANK_MISMATCH',
  status: 'FAIL',
  severity: 'FRAUD',
  message: 'Bank details differ.',
  invoiceValue: 'Account 999',
  expectedValue: 'Account 100',
  nextAction: 'Call the vendor.',
};

const poFailure: CheckResult = {
  code: 'OVER_PO_LIMIT',
  status: 'FAIL',
  severity: 'HOLD',
  message: 'Over the PO.',
  invoiceValue: 'a',
  expectedValue: 'b',
  nextAction: 'Amend the PO.',
};

/**
 * Builds a decided invoice with the given checks and decision.
 */
function build(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv-1',
    batchId: 'batch-1',
    fileName: 'one.pdf',
    fileSizeBytes: 10,
    sequence: 0,
    submitterName: 'Asha Rao',
    submitterEmail: 'asha@company.example',
    createdAt: '2026-12-29T10:00:00.000Z',
    status: 'DECIDED',
    decision: 'HOLD',
    reason: 'Bank details differ.',
    nextAction: 'Call the vendor.',
    fields: null,
    evidence: null,
    extractionSource: 'AI',
    hasTextLayer: true,
    stages: [],
    checks: [bankFailure],
    reviews: [],
    audit: [],
    ...overrides,
  };
}

interface Backend {
  invoice: Invoice;
  reviewBodies: Array<Record<string, unknown>>;
  reruns: number;
  refuse: string | null;
}

/**
 * Serves one invoice and records the review and re-run requests made against it.
 */
function serve(invoice: Invoice): Backend {
  const backend: Backend = { invoice, reviewBodies: [], reruns: 0, refuse: null };
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/review') && method === 'POST') {
      if (backend.refuse !== null) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: backend.refuse }), { status: 409 }),
        );
      }
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      backend.reviewBodies.push(body);
      backend.invoice = {
        ...backend.invoice,
        reviews: [
          ...backend.invoice.reviews,
          {
            action: String(body.action),
            reviewerName: String(body.reviewerName),
            note: String(body.note),
            verifiedByPhone: body.verifiedByPhone === true,
            override: true,
            at: '2026-12-29T11:00:00.000Z',
          },
        ],
      };
      return Promise.resolve(new Response(JSON.stringify({ accepted: true }), { status: 202 }));
    }
    if (url.endsWith('/rerun') && method === 'POST') {
      backend.reruns += 1;
      return Promise.resolve(new Response(JSON.stringify({ accepted: true }), { status: 202 }));
    }
    if (/\/api\/invoices\/inv-1$/.test(url)) {
      return Promise.resolve(new Response(JSON.stringify(backend.invoice)));
    }
    if (url.endsWith('/api/batches/batch-1')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: 'batch-1',
            submitterName: 'Asha Rao',
            submitterEmail: 'asha@company.example',
            createdAt: '2026-12-29T10:00:00.000Z',
            totalBytes: 10,
            invoiceIds: ['inv-1'],
            invoices: [backend.invoice],
            progress: { total: 1, decided: 1, processing: 0, queued: 0, percentComplete: 100 },
          }),
        ),
      );
    }
    return original(input, init);
  }) as unknown as typeof fetch;
  return backend;
}

/**
 * Fills the reviewer name and note.
 */
function fillForm(name = 'Ravi Menon', note = 'Checked with the buyer.'): void {
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Note'), { target: { value: note } });
}

describe('ReviewPanel', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = original;
  });

  test('keeps every button off until there is a name and a note', () => {
    serve(build({ checks: [poFailure] }));
    render(<ReviewPanel invoice={build({ checks: [poFailure] })} onDone={() => undefined} />);

    const approve = screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Reject' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    fillForm();

    expect(approve.disabled).toBe(false);
    expect(screen.getByText(/Approving overrides OVER_PO_LIMIT/)).toBeTruthy();
  });

  test('needs the phone tick to approve a fraud risk but not to reject or ask for a correction', () => {
    serve(build());
    render(<ReviewPanel invoice={build()} onDone={() => undefined} />);
    fillForm();

    const approve = screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Reject' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(
      (screen.getByRole('button', { name: 'Request correction' }) as HTMLButtonElement).disabled,
    ).toBe(false);

    fireEvent.click(screen.getByRole('checkbox'));

    expect(approve.disabled).toBe(false);
  });

  test('sends the decision with the name, note and phone confirmation, then reports it is done', async () => {
    const backend = serve(build());
    const done = mock(() => undefined);
    render(<ReviewPanel invoice={build()} onDone={done} />);
    fillForm();
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(backend.reviewBodies).toEqual([
      {
        action: 'APPROVE',
        reviewerName: 'Ravi Menon',
        note: 'Checked with the buyer.',
        verifiedByPhone: true,
      },
    ]);
  });

  test('sends reject and request correction as their own actions', async () => {
    const backend = serve(build({ checks: [poFailure] }));
    const done = mock(() => undefined);
    const view = render(<ReviewPanel invoice={build({ checks: [poFailure] })} onDone={done} />);
    fillForm();

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    view.unmount();

    render(<ReviewPanel invoice={backend.invoice} onDone={done} />);
    fillForm('Ravi Menon', 'Please resend.');
    fireEvent.click(screen.getByRole('button', { name: 'Request correction' }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(2));

    expect(backend.reviewBodies.map((body) => body.action)).toEqual([
      'REJECT',
      'REQUEST_CORRECTION',
    ]);
  });

  test('shows the reason when the server refuses and does not report done', async () => {
    const backend = serve(build({ checks: [poFailure] }));
    backend.refuse = 'A rejected invoice cannot be approved.';
    const done = mock(() => undefined);
    render(<ReviewPanel invoice={build({ checks: [poFailure] })} onDone={done} />);
    fillForm();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('A rejected invoice cannot be approved.')).toBeTruthy();
    expect(done).not.toHaveBeenCalled();
  });

  test('remembers the reviewer name for next time', () => {
    serve(build());
    const first = render(<ReviewPanel invoice={build()} onDone={() => undefined} />);
    fillForm('Ravi Menon', '');
    first.unmount();

    render(<ReviewPanel invoice={build()} onDone={() => undefined} />);

    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Ravi Menon');
  });

  test('lists earlier decisions with the override and phone tags and no form once decided', () => {
    const decided = build({
      decision: 'APPROVE',
      reviews: [
        {
          action: 'APPROVE',
          reviewerName: 'Ravi Menon',
          note: 'Called Kaveri, new account confirmed.',
          verifiedByPhone: true,
          override: true,
          at: '2026-12-29T11:00:00.000Z',
        },
      ],
    });
    render(<ReviewPanel invoice={decided} onDone={() => undefined} />);

    const list = screen.getByRole('region', { name: 'Earlier decisions' });
    expect(within(list).getByText('Approved')).toBeTruthy();
    expect(within(list).getByText('Called Kaveri, new account confirmed.')).toBeTruthy();
    expect(within(list).getByText('Override recorded')).toBeTruthy();
    expect(within(list).getByText('Verified by phone')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

describe('InvoiceView review and re-run', () => {
  afterEach(() => {
    cleanup();
    globalThis.fetch = original;
  });

  test('offers a Review tab for a hold and opens it from the decision card', async () => {
    serve(build());
    render(<InvoiceView invoiceId="inv-1" />);

    const tab = await screen.findByRole('tab', { name: /Review/ });
    expect(tab.textContent).toContain('Needs decision');

    fireEvent.click(screen.getByRole('button', { name: 'Review this invoice' }));

    expect(screen.getByRole('tab', { name: /Review/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: 'Request correction' })).toBeTruthy();
  });

  test('has no Review tab for an approved invoice nobody reviewed', async () => {
    serve(build({ decision: 'APPROVE', checks: [], reason: 'All 15 checks passed.' }));
    render(<InvoiceView invoiceId="inv-1" />);

    await screen.findByRole('tab', { name: /Checks/ });
    expect(screen.queryByRole('tab', { name: /Review/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Review this invoice' })).toBeNull();
  });

  test('offers the original PDF as a download', async () => {
    serve(build());
    render(<InvoiceView invoiceId="inv-1" />);

    const link = await screen.findByRole('link', { name: 'Download original PDF' });
    expect(link.getAttribute('href')).toContain('/api/invoices/inv-1/pdf?download=1');
  });

  test('runs the checks again on request', async () => {
    const backend = serve(build());
    render(<InvoiceView invoiceId="inv-1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Run the checks again' }));

    await waitFor(() => expect(backend.reruns).toBe(1));
  });
});

describe('Review queue', () => {
  afterEach(() => {
    cleanup();
  });

  test('lists holds with fraud risks marked and each one opens its invoice', async () => {
    fetchState.queue = {
      items: [
        {
          id: 'inv-9',
          batchId: 'b',
          fileName: 'bank.pdf',
          invoiceNumber: 'SIT-220',
          vendorName: 'Sahyadri Industrial Tools',
          total: 8260000,
          currency: 'INR',
          createdAt: '2026-12-29T10:00:00.000Z',
          reason: 'Bank details differ.',
          nextAction: 'Call the vendor.',
          fraud: true,
          failedCodes: ['BANK_MISMATCH'],
        },
        {
          id: 'inv-8',
          batchId: 'b',
          fileName: 'scan.pdf',
          invoiceNumber: null,
          vendorName: null,
          total: null,
          currency: null,
          createdAt: '2026-12-29T09:00:00.000Z',
          reason: 'Missing invoice number.',
          nextAction: 'Ask the vendor.',
          fraud: false,
          failedCodes: ['MISSING_FIELD'],
        },
      ],
      total: 2,
      fraud: 1,
    };

    render(<ReviewQueueList batchId={null} />);

    const first = await screen.findByRole('link', { name: /SIT-220/ });
    expect(first.getAttribute('href')).toBe('/invoices/inv-9');
    expect(within(first).getByText('Fraud risk')).toBeTruthy();
    expect(within(first).getByText('\u20B982,600.00')).toBeTruthy();
    const second = screen.getByRole('link', { name: /scan\.pdf/ });
    expect(within(second).getByText('Hold')).toBeTruthy();
    expect(screen.getByText(/2 waiting. Fraud risks come first/)).toBeTruthy();
  });

  test('says when nothing is waiting', async () => {
    fetchState.queue = { items: [], total: 0, fraud: 0 };

    render(<ReviewQueueList batchId={null} />);

    expect(await screen.findByText('Nothing is waiting for review')).toBeTruthy();
  });

  test('is a tab on the dashboard with the number waiting', async () => {
    fetchState.queue = {
      items: [
        {
          id: 'inv-9',
          batchId: 'b',
          fileName: 'bank.pdf',
          invoiceNumber: 'SIT-220',
          vendorName: 'Sahyadri Industrial Tools',
          total: 8260000,
          currency: 'INR',
          createdAt: '2026-12-29T10:00:00.000Z',
          reason: 'Bank details differ.',
          nextAction: null,
          fraud: true,
          failedCodes: ['BANK_MISMATCH'],
        },
      ],
      total: 1,
      fraud: 1,
    };

    render(<RunsPage />);

    const tab = await screen.findByRole('tab', { name: /Needs review/ });
    await waitFor(() => expect(tab.textContent).toContain('1'));
    fireEvent.click(tab);

    expect(await screen.findByRole('link', { name: /SIT-220/ })).toBeTruthy();
  });
});
