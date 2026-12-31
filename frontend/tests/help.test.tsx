import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import HelpPage from '../src/app/help/page';
import { CheckList } from '../src/components/CheckList';
import { HelpLink } from '../src/components/HelpLink';
import { CHECK_ORDER, HELP_TOPICS, describeFrom, helpHref } from '../src/lib/help';
import { CHECK_INFO } from '../src/lib/labels';
import type { CheckResult } from '../src/lib/types';
import { navState } from './setup';

/**
 * Moves the address hash and tells the page, as a click on a link would.
 */
function goTo(hash: string): void {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new Event('hashchange'));
  });
}

describe('Help page', () => {
  beforeEach(() => {
    window.location.hash = '';
    navState.path = '/';
    navState.search = '';
  });

  afterEach(() => {
    cleanup();
  });

  test('lists every topic in order and starts on Start here', () => {
    render(<HelpPage />);

    const links = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('#'));
    expect(links.map((link) => link.textContent)).toEqual(
      HELP_TOPICS.map((topic, index) => `${index + 1}${topic.title}`),
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Start here' })).toBeTruthy();
    expect(screen.getByText(/The AI never makes the decision/)).toBeTruthy();
  });

  test('shows the animated screen showcase with every step and a Settings link', () => {
    render(<HelpPage />);

    expect(screen.getByRole('tablist', { name: 'Screen showcase' })).toBeTruthy();
    const tabs = screen.getByRole('tablist', { name: 'Screen showcase' });
    expect(tabs.textContent).toContain('1. Upload');
    expect(tabs.textContent).toContain('5. Insights');
    fireEvent.click(screen.getByRole('tab', { name: '3. Result' }));
    expect(screen.getByRole('tabpanel').textContent).toContain('Vendor is approved');
    const settings = within(screen.getByRole('region', { name: 'Start here' }));
    expect(settings.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });

  test('lists 15 edge cases in three groups with the samples to try', () => {
    render(<HelpPage />);

    goTo('edge-cases');

    const topic = within(screen.getByRole('region', { name: 'Edge cases' }));
    expect(topic.getByText(/15 situations/)).toBeTruthy();
    expect(topic.getAllByRole('listitem')).toHaveLength(15);
    expect(topic.getByText('Disguised duplicate')).toBeTruthy();
    expect(topic.getByText('Tax above the agreed rate')).toBeTruthy();
    expect(topic.getByText('AI does not answer')).toBeTruthy();
  });

  test('shows the topic named in the address', () => {
    render(<HelpPage />);

    goTo('outcomes');

    expect(screen.getByRole('heading', { level: 2, name: 'Approve, hold, reject' })).toBeTruthy();
    expect(screen.getByText('Approve - ready for payment')).toBeTruthy();
    expect(screen.getByText('Reject - must not be paid')).toBeTruthy();
    expect(screen.getByText(/The strictest result wins/)).toBeTruthy();
  });

  test('explains all 15 checks and opens straight to one from a deep link', () => {
    render(<HelpPage />);

    goTo('check-BANK_MISMATCH');

    expect(screen.getByRole('heading', { level: 2, name: 'The 15 checks' })).toBeTruthy();
    for (const check of CHECK_ORDER) {
      expect(
        screen.getByRole('heading', { level: 3, name: CHECK_INFO[check.code]?.title }),
      ).toBeTruthy();
    }
    expect(CHECK_ORDER).toHaveLength(15);
    const focused = document.getElementById('check-BANK_MISMATCH') as HTMLElement;
    expect(focused.className).toContain('ring-2');
    expect(focused.textContent).toContain('Hold, fraud risk');
    expect(focused.textContent).toContain('Never use a number printed on the invoice');
  });

  test('offers a way back to the page you came from', () => {
    navState.search = `?from=${encodeURIComponent('/invoices/abc')}`;

    render(<HelpPage />);

    const back = screen.getByRole('link', { name: /Back to your invoice/ });
    expect(back.getAttribute('href')).toBe('/invoices/abc');
  });

  test('ignores a from address that is not a local page', () => {
    navState.search = `?from=${encodeURIComponent('https://evil.example/x')}`;

    render(<HelpPage />);

    expect(screen.queryByRole('link', { name: /^\u2190 Back to/ })).toBeNull();
  });

  test('walks the topics with previous and next and ends on Upload', () => {
    render(<HelpPage />);

    expect(screen.getByRole('link', { name: /Previous Home/ }).getAttribute('href')).toBe('/');
    expect(
      screen.getByRole('link', { name: /Next Approve, hold, reject/ }).getAttribute('href'),
    ).toBe('/help#outcomes');

    goTo('limits');

    expect(screen.getByRole('link', { name: /Next Try it: Upload/ }).getAttribute('href')).toBe(
      '/upload',
    );
    expect(
      screen.getByRole('link', { name: /Previous Sample invoices/ }).getAttribute('href'),
    ).toBe('/help#samples');
  });

  test('keeps the from address when walking between topics', () => {
    navState.search = `?from=${encodeURIComponent('/runs/r1')}`;

    render(<HelpPage />);

    expect(
      screen.getByRole('link', { name: /Next Approve, hold, reject/ }).getAttribute('href'),
    ).toBe(`/help?from=${encodeURIComponent('/runs/r1')}#outcomes`);
  });

  test('describes the samples and the two mixes', () => {
    render(<HelpPage />);

    goTo('samples');

    expect(screen.getByText('Changed bank account')).toBeTruthy();
    expect(screen.getByText('Quick mix - 10 invoices')).toBeTruthy();
    expect(screen.getByText('Full mix - 20 invoices')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Upload to try them' }).getAttribute('href')).toBe(
      '/upload',
    );
  });

  test('is reachable from the top bar', () => {
    render(<HelpPage />);

    expect(screen.getByRole('link', { name: 'Help' }).getAttribute('href')).toBe('/help');
  });
});

describe('help links from other pages', () => {
  afterEach(() => {
    cleanup();
  });

  test('a HelpLink carries the page you are on', () => {
    navState.path = '/runs/r1';

    render(<HelpLink topic="outcomes">What do these outcomes mean?</HelpLink>);

    expect(screen.getByRole('link').getAttribute('href')).toBe(
      `/help?from=${encodeURIComponent('/runs/r1')}#outcomes`,
    );
  });

  test('a failed check links to its own explanation', () => {
    navState.path = '/invoices/abc';
    const check: CheckResult = {
      code: 'DUPLICATE',
      status: 'FAIL',
      severity: 'REJECT',
      message: 'Same invoice number.',
      invoiceValue: 'INV/45',
      expectedValue: 'None',
      nextAction: 'Do not pay.',
    };

    render(<CheckList checks={[check]} />);

    expect(
      screen.getByRole('link', { name: 'What does this check mean?' }).getAttribute('href'),
    ).toBe(`/help?from=${encodeURIComponent('/invoices/abc')}#check-DUPLICATE`);
  });
});

describe('help helpers', () => {
  test('builds links with and without a from address', () => {
    expect(helpHref('terms')).toBe('/help#terms');
    expect(helpHref('terms', '/upload')).toBe(`/help?from=${encodeURIComponent('/upload')}#terms`);
  });

  test('names the places you can come back to', () => {
    expect(describeFrom('/')).toBe('Home');
    expect(describeFrom('/upload')).toBe('Upload');
    expect(describeFrom('/runs')).toBe('Runs');
    expect(describeFrom('/runs/r1')).toBe('your run');
    expect(describeFrom('/invoices/i1')).toBe('your invoice');
    expect(describeFrom('/other')).toBeNull();
    expect(describeFrom('//evil.example')).toBeNull();
    expect(describeFrom('https://evil.example')).toBeNull();
  });
});

describe('help click', () => {
  test('a topic link points at its own hash', () => {
    render(<HelpPage />);

    const link = screen.getByRole('link', { name: /Terms explained/ });
    expect(link.getAttribute('href')).toBe('#terms');
    fireEvent.click(link);
    cleanup();
  });
});
