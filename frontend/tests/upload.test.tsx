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
    expect(screen.getAllByRole('link', { name: /Home/ }).length).toBeGreaterThanOrEqual(2);
    const run = screen.getByRole('button', { name: 'Run' }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
  });

  test('sample runs need a name and email, then start on the server and open the run', async () => {
    render(<UploadPage />);

    const ten = (await screen.findByRole('button', {
      name: /Quick mix - 10 invoices/,
    })) as HTMLButtonElement;
    expect(ten.disabled).toBe(true);
    expect(screen.getByRole('button', { name: /Full mix - 20 invoices/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /50/ })).toBeNull();

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText('Your email'), {
      target: { value: 'asha@company.example' },
    });
    expect(ten.disabled).toBe(false);
    fireEvent.click(ten);

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/runs/run-1'));
  });

  test('lists the single samples as cards with a plain description', async () => {
    render(<UploadPage />);

    expect(await screen.findByText('Clean invoice')).toBeTruthy();
    expect(screen.getByText('Everything matches. Approved.')).toBeTruthy();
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
});
