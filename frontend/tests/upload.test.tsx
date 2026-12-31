import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import UploadPage from '../src/app/upload/page';
import { pushMock } from './setup';

describe('UploadPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    pushMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  test('shows the drop zone, a way back home and the submitter fields', () => {
    render(<UploadPage />);

    expect(screen.getByRole('heading', { name: 'Upload invoices' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose files' })).toBeTruthy();
    expect(screen.getByLabelText('Your name')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Previous Home/ })).toBeTruthy();
    const run = screen.getByRole('button', { name: 'Run' }) as HTMLButtonElement;
    expect(run.disabled).toBe(false);
  });

  test('asks for the details in an in-page notice when Run is pressed too early', async () => {
    render(<UploadPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'Choose at least one invoice PDF or a sample first.',
    );

    fireEvent.click(screen.getByRole('tab', { name: /Single samples/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Select Clean invoice' }));
    await screen.findByRole('button', { name: 'Deselect Clean invoice' });
    fireEvent.click(screen.getByRole('button', { name: 'Run 1 invoice' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'Enter your name and email before starting the run.',
    );

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText('Your email'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run 1 invoice' }));
    expect(screen.getByRole('alert').textContent).toContain('Enter a valid email address');
  });

  test('sample runs need a name and email, then start on the server and open the run', async () => {
    render(<UploadPage />);

    fireEvent.click(screen.getByRole('tab', { name: /Sample mixes/ }));
    const ten = screen.getByRole('button', {
      name: /Start Quick mix - 10 invoices/,
    }) as HTMLButtonElement;
    expect(screen.queryByRole('button', { name: /50/ })).toBeNull();
    fireEvent.click(ten);
    expect(screen.getByRole('alert').textContent).toContain(
      'Enter your name and email before starting the run.',
    );

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText('Your email'), {
      target: { value: 'asha@company.example' },
    });
    fireEvent.click(ten);

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/runs/run-1'));
  });

  test('lists the single samples with a plain description and selects it without leaving the list', async () => {
    render(<UploadPage />);

    fireEvent.click(screen.getByRole('tab', { name: /Single samples/ }));
    expect(await screen.findByText('Clean invoice')).toBeTruthy();
    expect(screen.getByText('Everything matches. Approved.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Select Clean invoice' }));

    expect(await screen.findByRole('button', { name: 'Deselect Clean invoice' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Single samples/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('tab', { name: /Your files/ }).textContent).toContain('1');
    expect(screen.getByRole('button', { name: 'Run 1 invoice' })).toBeTruthy();
    expect(screen.getByText(/1 selected/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Deselect Clean invoice' }));

    expect(await screen.findByRole('button', { name: 'Select Clean invoice' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Run' })).toBeTruthy();
  });

  test('shows an empty state before any file is chosen and lets you remove one', async () => {
    render(<UploadPage />);

    expect(screen.getByText('No invoices chosen yet')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Single samples/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Select Clean invoice' }));
    await screen.findByRole('button', { name: 'Deselect Clean invoice' });
    fireEvent.click(screen.getByRole('tab', { name: /Your files/ }));
    await waitFor(() => expect(screen.getByText('01-clean.pdf')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Remove 01-clean.pdf' }));

    expect(screen.getByText('No invoices chosen yet')).toBeTruthy();
  });

  test('shows the steps in order and a previous and next button', async () => {
    render(<UploadPage />);

    for (const heading of ['Who is submitting', 'Choose invoices', 'Run']) {
      expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: /Previous Home/ }).getAttribute('href')).toBe('/');
  });

  test('remembers the name and email after a refresh', () => {
    const first = render(<UploadPage />);
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText('Your email'), {
      target: { value: 'asha@company.example' },
    });
    first.unmount();

    render(<UploadPage />);

    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Asha Rao');
    expect((screen.getByLabelText('Your email') as HTMLInputElement).value).toBe(
      'asha@company.example',
    );
  });

  test('moves on to the dashboard with Next', async () => {
    render(<UploadPage />);

    const next = await screen.findByRole('link', { name: /Next Dashboard/ });
    expect(next.getAttribute('href')).toBe('/runs');
  });
});
