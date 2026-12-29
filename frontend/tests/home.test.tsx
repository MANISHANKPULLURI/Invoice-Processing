import { afterEach, describe, expect, mock, test } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';

globalThis.fetch = mock(() =>
  Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200 })),
) as unknown as typeof fetch;

mock.module('next/navigation', () => ({ useRouter: () => ({ push: () => undefined }) }));
mock.module('next/link', () => ({
  default: ({ href, children }: { href: string; children: unknown }) => (
    <a href={href}>{children as string}</a>
  ),
}));

const { default: HomePage } = await import('../src/app/page');

describe('HomePage', () => {
  afterEach(() => {
    cleanup();
  });

  test('shows the heading, drop zone and submitter fields', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { name: 'From PDF to decision' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose files' })).toBeTruthy();
    expect(screen.getByLabelText('Your name')).toBeTruthy();
    expect(screen.getByLabelText('Your email')).toBeTruthy();
    const run = screen.getByRole('button', { name: 'Run' }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
  });
});
