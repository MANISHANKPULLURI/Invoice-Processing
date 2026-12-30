import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import { StageBar } from '../src/components/StageBar';
import type { Invoice } from '../src/lib/types';

/**
 * Builds an invoice whose stages have the given latest statuses.
 */
function withStages(statuses: Array<[string, string]>): Invoice {
  return {
    stages: statuses.map(([stage, status]) => ({ stage, status, at: '2026-12-30T10:00:00.000Z' })),
  } as unknown as Invoice;
}

describe('StageBar', () => {
  afterEach(cleanup);

  test('names the running stage and describes every stage for screen readers', () => {
    render(
      <StageBar
        invoice={withStages([
          ['READ', 'PASSED'],
          ['EXTRACT', 'RUNNING'],
        ])}
      />,
    );

    expect(screen.getByText('Extract')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Extract running');
  });

  test('says Waiting before anything starts and Done after every stage', () => {
    const first = render(<StageBar invoice={withStages([])} />);
    expect(screen.getByText('Waiting')).toBeTruthy();
    first.unmount();

    render(
      <StageBar
        invoice={withStages(
          ['READ', 'EXTRACT', 'VALIDATE', 'MATCH', 'DECIDE'].map((stage) => [stage, 'PASSED']),
        )}
      />,
    );
    expect(screen.getByText('Done')).toBeTruthy();
  });

  test('marks a failed stage by name', () => {
    render(<StageBar invoice={withStages([['READ', 'FAILED']])} />);

    expect(screen.getByText('Read failed')).toBeTruthy();
  });
});
