import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import HomePage from '../src/app/page';

describe('HomePage', () => {
  afterEach(() => {
    cleanup();
  });

  test('shows the brand at the top left linking home', () => {
    render(<HomePage />);

    const brand = screen.getByRole('link', { name: 'Invoice Processing' });
    expect(brand.getAttribute('href')).toBe('/');
  });

  test('keeps the top bar to the brand, Help and the theme toggle', () => {
    render(<HomePage />);

    expect(screen.queryByRole('link', { name: 'Runs' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'New run' })).toBeNull();
    expect(screen.queryByText(/runs? in progress/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Help' }).getAttribute('href')).toBe('/help');
    expect(screen.getByRole('button', { name: /Switch to (dark|light) mode/ })).toBeTruthy();
  });

  test('links straight to the Dashboard from the top bar', () => {
    render(<HomePage />);

    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/runs');
  });

  test('puts the brand at the left corner of a full-width bar', () => {
    render(<HomePage />);

    const bar = screen.getByRole('navigation', { name: 'Main' });
    expect(bar.className).toContain('w-full');
    expect(bar.className).not.toContain('max-w-6xl');
    expect(bar.firstElementChild?.querySelector('a')?.getAttribute('href')).toBe('/');
  });

  test('says under the brand who the app is built for', () => {
    render(<HomePage />);

    expect(screen.getByText('Zamp AI')).toBeTruthy();
    expect(screen.getByText('Built for')).toBeTruthy();
  });

  test('states only facts about the app and gives one way forward', () => {
    render(<HomePage />);

    expect(screen.getByText('checks on every invoice')).toBeTruthy();
    expect(screen.getByText('PDFs in one run')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Outcomes' })).toBeTruthy();
    expect(screen.getByText('Ready for payment')).toBeTruthy();
    expect(screen.queryByText(/400 vendor invoices/)).toBeNull();
    expect(screen.queryByText(/You are an accounts payable analyst/)).toBeNull();
    const next = screen.getByRole('link', { name: /Upload invoices/ });
    expect(next.getAttribute('href')).toBe('/upload');
    expect(screen.queryByRole('link', { name: /Previous/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /View past runs/ })).toBeNull();
  });

  test('fits one screen on large displays without scrolling', () => {
    const { container } = render(<HomePage />);

    const page = container.firstElementChild as HTMLElement;
    expect(page.className).toContain('tall:h-full');
    expect(page.className).toContain('tall:overflow-clip');
  });

  test('lists the seven steps and who does each one', () => {
    render(<HomePage />);

    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(7);
    for (const step of ['Upload', 'Read', 'Extract', 'Validate', 'Match', 'Decide', 'Review']) {
      expect(screen.getAllByText(step, { exact: false })[0]).toBeTruthy();
    }
    expect(screen.getAllByText(/never makes the decision/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('A person').length).toBeGreaterThan(0);
  });
});
