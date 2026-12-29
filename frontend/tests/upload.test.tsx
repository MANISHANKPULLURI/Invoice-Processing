import { afterEach, describe, expect, mock, test } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const batchNames = ['01-nos-401.pdf', '02-scan.pdf', '03-nos-402.pdf'];

globalThis.fetch = mock((input: string | URL | Request) => {
  const url = String(input);
  if (url.endsWith('/api/samples/batch-50')) {
    return Promise.resolve(
      new Response(
        JSON.stringify({ items: batchNames.map((fileName) => ({ fileName, sizeBytes: 1 })) }),
      ),
    );
  }
  if (url.endsWith('/api/samples')) {
    return Promise.resolve(
      new Response(JSON.stringify({ items: [{ fileName: '01-clean.pdf', sizeBytes: 1 }] })),
    );
  }
  return Promise.resolve(new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' })));
}) as unknown as typeof fetch;

mock.module('next/navigation', () => ({ useRouter: () => ({ push: () => undefined }) }));
mock.module('next/link', () => ({
  default: ({ href, children }: { href: string; children: unknown }) => (
    <a href={href}>{children as string}</a>
  ),
}));

const { default: UploadPage } = await import('../src/app/upload/page');

describe('UploadPage', () => {
  afterEach(() => {
    cleanup();
  });

  test('shows the heading, drop zone and submitter fields', () => {
    render(<UploadPage />);

    expect(screen.getByRole('heading', { name: 'From PDF to decision' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose files' })).toBeTruthy();
    expect(screen.getByLabelText('Your name')).toBeTruthy();
    expect(screen.getByLabelText('Your email')).toBeTruthy();
    const run = screen.getByRole('button', { name: 'Run' }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
  });

  test('loads the whole sample batch into the selection', async () => {
    render(<UploadPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Load all 50 samples' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Run 3 invoices' })).toBeTruthy(),
    );
    for (const name of batchNames) {
      expect(screen.getByText(name, { exact: false })).toBeTruthy();
    }
  });
});
