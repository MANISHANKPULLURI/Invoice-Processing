import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import { AppNav } from '../src/components/AppNav';
import RunsPage from '../src/app/runs/page';
import { fetchState } from './setup';

const finished = {
  id: 'run-done',
  submitterName: 'Asha Rao',
  submitterEmail: 'asha@company.example',
  createdAt: '2026-12-29T10:00:00.000Z',
  totalInvoices: 5,
  decided: 5,
  pending: 0,
  approved: 1,
  held: 3,
  rejected: 1,
  correctionRequested: 0,
  amountsOnHold: [{ currency: 'INR', amount: 15930000 }],
  complete: true,
};

const running = {
  ...finished,
  id: 'run-live',
  totalInvoices: 10,
  decided: 4,
  pending: 6,
  complete: false,
};

describe('Runs page', () => {
  beforeEach(() => {
    fetchState.runs = [];
  });

  afterEach(() => {
    cleanup();
  });

  test('shows an empty state with a link to start', async () => {
    render(<RunsPage />);

    expect(await screen.findByText('No runs yet.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Start your first run' }).getAttribute('href')).toBe(
      '/upload',
    );
  });

  test('lists runs with progress, counts and the amount on hold in rupees', async () => {
    fetchState.runs = [running, finished];
    render(<RunsPage />);

    expect(await screen.findByText('4 of 10')).toBeTruthy();
    expect(screen.getByText('Complete')).toBeTruthy();
    expect(screen.getAllByText('\u20B91,59,300.00').length).toBe(2);
    expect(screen.getAllByText('1 / 3 / 1').length).toBe(2);
    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(screen.getByRole('region', { name: 'All runs' })).toBeTruthy();
    expect(links).toContain('/runs/run-live');
    expect(links).toContain('/runs/run-done');
  });

  test('offers a report download beside every run', async () => {
    fetchState.runs = [running, finished];
    render(<RunsPage />);

    const downloads = await screen.findAllByRole('link', { name: /Download report for the run/ });
    expect(downloads.length).toBe(2);
    expect(downloads.map((link) => link.getAttribute('href'))).toEqual(
      expect.arrayContaining([
        expect.stringContaining('/api/batches/run-live/report'),
        expect.stringContaining('/api/batches/run-done/report'),
      ]),
    );
  });
});

describe('AppNav run shortcut', () => {
  beforeEach(() => {
    fetchState.runs = [];
  });

  afterEach(() => {
    cleanup();
  });

  test('offers a way back to a run that is still processing', async () => {
    fetchState.runs = [running, finished];
    render(<AppNav />);

    const shortcut = await screen.findByRole('link', { name: /1 run in progress/ });
    expect(shortcut.getAttribute('href')).toBe('/runs/run-live');
    expect(shortcut.textContent).toContain('4/10 done');
  });

  test('shows no shortcut when every run is complete', async () => {
    fetchState.runs = [finished];
    render(<AppNav />);

    await screen.findByRole('link', { name: 'Help' });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(screen.queryByRole('link', { name: /in progress/ })).toBeNull();
  });
});

describe('Previous and Next between pages', () => {
  beforeEach(() => {
    fetchState.runs = [running, finished];
  });

  afterEach(() => {
    cleanup();
  });

  test('the top bar no longer lists every page', async () => {
    render(<RunsPage />);

    await screen.findByRole('link', { name: 'Help' });
    for (const name of ['Home', 'New run', 'Runs']) {
      expect(screen.queryByRole('link', { name })).toBeNull();
    }
    expect(screen.getByRole('link', { name: 'Invoice Processing' }).getAttribute('href')).toBe('/');
  });

  test('the runs page goes back to Upload and on to your latest run', async () => {
    render(<RunsPage />);

    expect(
      (await screen.findByRole('link', { name: /Previous Upload/ })).getAttribute('href'),
    ).toBe('/upload');
    const next = await screen.findByRole('link', { name: /Next Latest run/ });
    expect(next.getAttribute('href')).toBe('/runs/run-live');
  });
});
