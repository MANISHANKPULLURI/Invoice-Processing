import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  test('speaks to an accounts payable analyst and gives one way forward', () => {
    render(<HomePage />);

    expect(screen.getByText('For accounts payable teams')).toBeTruthy();
    expect(screen.getByText('You are an accounts payable analyst')).toBeTruthy();
    const next = screen.getByRole('link', { name: /Start with step 1: Upload/ });
    expect(next.getAttribute('href')).toBe('/upload');
    expect(screen.queryByRole('link', { name: /View past runs/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Three outcomes' })).toBeNull();
  });

  test('fits one screen on large displays without scrolling', () => {
    const { container } = render(<HomePage />);

    const page = container.firstElementChild as HTMLElement;
    expect(page.className).toContain('lg:h-dvh');
    expect(page.className).toContain('lg:overflow-hidden');
  });

  test('lists all seven stages as numbered buttons', () => {
    render(<HomePage />);

    const steps = ['Upload', 'Read', 'Extract', 'Validate', 'Match', 'Decide', 'Review'];
    for (const [index, step] of steps.entries()) {
      const button = screen.getByRole('button', { name: new RegExp(`^${step}:`) });
      expect(button.textContent).toBe(String(index + 1));
    }
  });

  test('shows an invoice in the middle of the ring instead of a person', () => {
    const { container } = render(<HomePage />);

    expect(container.querySelector('foreignObject svg')).not.toBeNull();
    expect(container.querySelector('foreignObject .scan-line')).not.toBeNull();
    expect(container.querySelectorAll('svg path.ring-seg').length).toBe(7);
  });

  test('explains the stage you pick and who does it', () => {
    render(<HomePage />);

    fireEvent.click(screen.getByRole('button', { name: /^Extract:/ }));

    expect(screen.getAllByText('Step 3 of 7').length).toBeGreaterThan(0);
    expect(screen.getByText('Done by AI')).toBeTruthy();
    expect(screen.getByText(/It never decides/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Extract:/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: /^Review:/ }));

    expect(screen.getByText('Done by A person')).toBeTruthy();
  });

  test('shows where you are in the four screens', () => {
    render(<HomePage />);

    expect(screen.getByRole('list', { name: 'Where you are' })).toBeTruthy();
    expect(screen.getByText('Learn').closest('[aria-current]')).not.toBeNull();
  });
});
