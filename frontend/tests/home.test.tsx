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

  test('has a menu with home, new run and runs', () => {
    render(<HomePage />);

    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'New run' }).getAttribute('href')).toBe('/upload');
    expect(screen.getByRole('link', { name: 'Runs' }).getAttribute('href')).toBe('/runs');
  });

  test('explains the whole life of an invoice in order', () => {
    render(<HomePage />);

    const steps = ['Upload', 'Read', 'Extract', 'Validate', 'Match', 'Decide', 'Review'];
    for (const step of steps) {
      expect(screen.getByRole('heading', { level: 3, name: step })).toBeTruthy();
    }
  });

  test('stays short: one start button and one outcomes line', () => {
    render(<HomePage />);

    const start = screen.getAllByRole('link', { name: 'Start processing invoices' });
    expect(start).toHaveLength(1);
    expect(start[0]?.getAttribute('href')).toBe('/upload');
    expect(screen.getByText('Approve')).toBeTruthy();
    expect(screen.getByText('Hold')).toBeTruthy();
    expect(screen.getByText('Reject')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Who is who' })).toBeNull();
  });
});
