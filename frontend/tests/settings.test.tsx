import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SettingsPage from '../src/app/settings/page';
import { parsePercent, rupeesToPaise } from '../src/components/SettingsView';

const original = globalThis.fetch;

interface Calls {
  saved: Array<Record<string, unknown>>;
  resets: number;
}

/**
 * Serves settings and records saves and resets.
 */
function serve(): Calls {
  const calls: Calls = { saved: [], resets: 0 };
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/api/settings') && method === 'PUT') {
      calls.saved.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return Promise.resolve(new Response(String(init?.body)));
    }
    if (url.endsWith('/api/settings')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            tolerancePercent: 2,
            toleranceCapPaise: 100000,
            approvalLimitPaise: 50000000,
          }),
        ),
      );
    }
    if (url.endsWith('/api/demo/reset')) {
      calls.resets += 1;
      return Promise.resolve(new Response(JSON.stringify({ ok: true })));
    }
    return original(input, init);
  }) as unknown as typeof fetch;
  return calls;
}

describe('settings parsing', () => {
  test('turns whole rupees into paise and rejects anything else', () => {
    expect(rupeesToPaise('1000')).toBe(100000);
    expect(rupeesToPaise('10.5')).toBeNull();
    expect(rupeesToPaise('-5')).toBeNull();
    expect(rupeesToPaise('')).toBeNull();
  });

  test('accepts a percent up to 100 with two decimals', () => {
    expect(parsePercent('2.5')).toBe(2.5);
    expect(parsePercent('100')).toBe(100);
    expect(parsePercent('101')).toBeNull();
    expect(parsePercent('2.555')).toBeNull();
  });
});

describe('Settings screen', () => {
  afterEach(() => {
    cleanup();
    globalThis.fetch = original;
  });

  test('shows saved values in rupees and saves edits as paise', async () => {
    const calls = serve();
    render(<SettingsPage />);

    const limit = (await screen.findByLabelText('Approval limit (rupees)')) as HTMLInputElement;
    expect(limit.value).toBe('500000');
    expect((screen.getByLabelText('Tolerance cap (rupees)') as HTMLInputElement).value).toBe(
      '1000',
    );

    fireEvent.change(limit, { target: { value: '600000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() => expect(calls.saved).toHaveLength(1));
    expect(calls.saved[0]).toEqual({
      tolerancePercent: 2,
      toleranceCapPaise: 100000,
      approvalLimitPaise: 60000000,
    });
    expect(await screen.findByText(/Saved\./)).toBeTruthy();
  });

  test('leads back to Home and on to Upload', async () => {
    serve();
    render(<SettingsPage />);

    expect((await screen.findByRole('link', { name: /Previous Home/ })).getAttribute('href')).toBe(
      '/',
    );
    expect(screen.getByRole('link', { name: /Next Upload invoices/ }).getAttribute('href')).toBe(
      '/upload',
    );
  });

  test('blocks saving an invalid value', async () => {
    serve();
    render(<SettingsPage />);

    fireEvent.change(await screen.findByLabelText('Approval limit (rupees)'), {
      target: { value: '0' },
    });

    expect(
      (screen.getByRole('button', { name: 'Save settings' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  test('asks before resetting the demo data', async () => {
    const calls = serve();
    render(<SettingsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Reset demo data' }));
    expect(calls.resets).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset everything' }));

    await waitFor(() => expect(calls.resets).toBe(1));
    expect(await screen.findByText(/Demo data reset/)).toBeTruthy();
  });
});
