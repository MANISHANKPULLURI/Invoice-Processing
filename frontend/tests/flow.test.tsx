import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InvoiceView } from '../src/components/InvoiceView';
import { JourneyBar } from '../src/components/JourneyBar';
import { PageNav } from '../src/components/PageNav';
import type { Invoice } from '../src/lib/types';

/**
 * Builds a decided invoice for navigation tests.
 */
function invoice(id: string, fileName: string): Invoice {
  return {
    id,
    batchId: 'batch-1',
    fileName,
    fileSizeBytes: 10,
    sequence: 0,
    submitterName: 'Asha Rao',
    submitterEmail: 'asha@company.example',
    createdAt: '2026-12-29T10:00:00.000Z',
    status: 'DECIDED',
    decision: 'APPROVE',
    reason: 'All 15 checks passed.',
    nextAction: 'Ready for payment.',
    fields: null,
    evidence: null,
    extractionSource: 'AI',
    hasTextLayer: true,
    stages: [],
    checks: [],
    reviews: [],
    audit: [],
  };
}

const run = [
  invoice('inv-1', 'one.pdf'),
  invoice('inv-2', 'two.pdf'),
  invoice('inv-3', 'three.pdf'),
];
const original = globalThis.fetch;

/**
 * Serves one invoice and its run from a fake backend.
 */
function serve(): void {
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = String(input);
    const match = /\/api\/invoices\/(inv-\d)$/.exec(url);
    if (match) {
      return Promise.resolve(
        new Response(JSON.stringify(run.find((item) => item.id === match[1]))),
      );
    }
    if (url.endsWith('/api/batches/batch-1')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: 'batch-1',
            submitterName: 'Asha Rao',
            submitterEmail: 'asha@company.example',
            createdAt: '2026-12-29T10:00:00.000Z',
            totalBytes: 30,
            invoiceIds: run.map((item) => item.id),
            invoices: run,
            progress: { total: 3, decided: 3, processing: 0, queued: 0, percentComplete: 100 },
          }),
        ),
      );
    }
    return Promise.resolve(new Response('{}', { status: 404 }));
  }) as unknown as typeof fetch;
}

describe('JourneyBar', () => {
  afterEach(cleanup);

  test('marks finished steps, the current step and later steps', () => {
    render(<JourneyBar current={2} links={['/', '/upload', '/runs/r1', null]} />);

    expect(screen.getByRole('link', { name: /Learn/ }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /Upload/ }).getAttribute('href')).toBe('/upload');
    expect(screen.queryByRole('link', { name: /Run/ })).toBeNull();
    expect(screen.getByText('Run').closest('[aria-current="step"]')).not.toBeNull();
    expect(screen.queryByRole('link', { name: /Result/ })).toBeNull();
  });
});

describe('PageNav', () => {
  afterEach(cleanup);

  test('shows previous and next with their labels and hints', () => {
    render(
      <PageNav
        prev={{ href: '/a', label: 'Back one', hint: 'first' }}
        next={{ href: '/b', label: 'Forward', hint: 'second' }}
      />,
    );

    expect(screen.getByRole('link', { name: /Back one/ }).getAttribute('href')).toBe('/a');
    expect(screen.getByRole('link', { name: /Forward/ }).getAttribute('href')).toBe('/b');
    expect(screen.getByText('Previous')).toBeTruthy();
    expect(screen.getByText('Next')).toBeTruthy();
  });

  test('leaves out a side that has no target', () => {
    render(<PageNav next={{ href: '/b', label: 'Forward' }} />);

    expect(screen.queryByText('Previous')).toBeNull();
    expect(screen.getByText('Next')).toBeTruthy();
  });
});

describe('InvoiceView previous and next invoice', () => {
  beforeEach(serve);

  afterEach(() => {
    cleanup();
    globalThis.fetch = original;
  });

  test('links to the neighbouring invoices of the same run', async () => {
    render(<InvoiceView invoiceId="inv-2" />);

    const prev = await screen.findByRole('link', { name: /Previous invoice/ });
    expect(prev.getAttribute('href')).toBe('/invoices/inv-1');
    expect(screen.getByRole('link', { name: /Next invoice/ }).getAttribute('href')).toBe(
      '/invoices/inv-3',
    );
    expect(screen.getByText(/invoice 2 of 3/)).toBeTruthy();
  });

  test('the first invoice goes back to the run and the last one on to all runs', async () => {
    const first = render(<InvoiceView invoiceId="inv-1" />);
    const back = await screen.findByRole('link', { name: /Run overview/ });
    expect(back.getAttribute('href')).toBe('/runs/batch-1');
    first.unmount();

    render(<InvoiceView invoiceId="inv-3" />);
    const done = await screen.findByRole('link', {
      name: /Dashboard You reached the last invoice/,
    });
    expect(done.getAttribute('href')).toBe('/runs');
  });
});

describe('InvoiceView tabs', () => {
  beforeEach(serve);

  afterEach(() => {
    cleanup();
    globalThis.fetch = original;
  });

  test('shows one topic at a time and switches with the tabs', async () => {
    render(<InvoiceView invoiceId="inv-2" />);

    const checks = await screen.findByRole('tab', { name: /Checks/ });
    expect(checks.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('No checks ran for this invoice.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /History/ }));

    expect(screen.getByRole('tab', { name: /History/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('No checks ran for this invoice.')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Fields and PDF/ }));

    expect(screen.getByTitle('Original PDF two.pdf')).toBeTruthy();
  });

  test('keeps the decision, next step and key facts beside the tabs', async () => {
    render(<InvoiceView invoiceId="inv-2" />);

    expect(await screen.findByText('All 15 checks passed.')).toBeTruthy();
    expect(screen.getByText('Ready for payment.')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Invoice facts' })).toBeTruthy();
  });
});
