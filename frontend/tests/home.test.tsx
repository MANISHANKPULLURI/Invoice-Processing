import { afterEach, describe, expect, mock, test } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';

mock.module('next/link', () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: unknown;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children as string}
    </a>
  ),
}));

const { default: HomePage } = await import('../src/app/page');

describe('HomePage', () => {
  afterEach(() => {
    cleanup();
  });

  test('shows the brand at the top left linking home', () => {
    render(<HomePage />);

    const brand = screen.getByRole('link', { name: 'Invoice Processing' });
    expect(brand.getAttribute('href')).toBe('/');
  });

  test('explains the whole life of an invoice in order', () => {
    render(<HomePage />);

    const steps = ['Upload', 'Read', 'Extract', 'Validate', 'Match', 'Decide', 'Review'];
    for (const step of steps) {
      expect(screen.getByRole('heading', { level: 3, name: step })).toBeTruthy();
    }
    expect(screen.getByRole('heading', { name: 'The life of an invoice' })).toBeTruthy();
  });

  test('explains the three outcomes', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { level: 3, name: 'Approve' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Hold' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Reject' })).toBeTruthy();
  });

  test('every start button goes to the upload page', () => {
    render(<HomePage />);

    const buttons = screen.getAllByRole('link', { name: 'Start processing invoices' });
    expect(buttons.length).toBe(2);
    for (const button of buttons) {
      expect(button.getAttribute('href')).toBe('/upload');
    }
  });
});
