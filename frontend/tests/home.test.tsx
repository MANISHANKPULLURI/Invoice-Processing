import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import HomePage from '../src/app/page';

describe('HomePage', () => {
  afterEach(() => {
    cleanup();
  });

  test('shows the product heading', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { name: 'From PDF to decision' })).toBeTruthy();
  });
});
