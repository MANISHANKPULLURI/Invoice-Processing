import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CheckList } from '../src/components/CheckList';
import { DecisionBadge } from '../src/components/DecisionBadge';
import { EmailDraftBox } from '../src/components/EmailDraftBox';
import { FieldsTable } from '../src/components/FieldsTable';
import type { CheckResult, Invoice } from '../src/lib/types';

const checks: CheckResult[] = [
  {
    code: 'BANK_MISMATCH',
    status: 'FAIL',
    severity: 'FRAUD',
    message: 'Bank details differ.',
    invoiceValue: 'Account 999999999999',
    expectedValue: 'Account 100000000005',
    nextAction: 'Call the number on file.',
  },
  {
    code: 'TEXT_MISMATCH',
    status: 'SKIPPED',
    severity: null,
    message: 'The PDF has no text layer.',
    invoiceValue: null,
    expectedValue: null,
    nextAction: null,
  },
  {
    code: 'ARITHMETIC',
    status: 'PASS',
    severity: null,
    message: 'Totals add up.',
    invoiceValue: null,
    expectedValue: null,
    nextAction: null,
  },
];

describe('DecisionBadge', () => {
  afterEach(cleanup);

  test('shows the decision as text', () => {
    render(<DecisionBadge decision="REJECT" />);
    expect(screen.getByText('Reject')).toBeTruthy();
  });

  test('shows Pending without a decision', () => {
    render(<DecisionBadge decision={null} />);
    expect(screen.getByText('Pending')).toBeTruthy();
  });
});

describe('CheckList', () => {
  afterEach(cleanup);

  test('shows failures and skips in full and puts failure values side by side', () => {
    render(<CheckList checks={checks} />);

    expect(screen.getByText('Bank account matches our records')).toBeTruthy();
    expect(screen.getByText('Matches the PDF text')).toBeTruthy();
    expect(screen.getByText('FAIL')).toBeTruthy();
    expect(screen.getByText('SKIPPED')).toBeTruthy();
    expect(screen.getByText('FRAUD RISK')).toBeTruthy();
    expect(screen.getByText('Account 999999999999')).toBeTruthy();
    expect(screen.getByText('Account 100000000005')).toBeTruthy();
  });

  test('folds passed checks away until you ask for them', () => {
    render(<CheckList checks={checks} />);

    expect(screen.queryByText('The numbers add up')).toBeNull();
    const toggle = screen.getByRole('button', { name: /Show 1 passed checks/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);

    expect(screen.getByText('The numbers add up')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Hide 1 passed checks/ })).toBeTruthy();
  });

  test('says so when every check passed', () => {
    render(<CheckList checks={[checks[2] as CheckResult]} />);

    expect(screen.getByText('Every check passed.')).toBeTruthy();
  });
});

describe('FieldsTable', () => {
  afterEach(cleanup);

  test('shows values with the words read from the document', () => {
    const invoice = {
      fields: {
        documentType: 'TAX_INVOICE',
        vendorName: 'Nimbus Office Supplies',
        gstin: null,
        invoiceNumber: 'NOS-101',
        invoiceDate: null,
        poNumber: 'PO-1001',
        lineItems: [],
        subtotal: null,
        delivery: null,
        packing: null,
        otherCharges: null,
        discount: null,
        tax: null,
        total: 5900000,
        currency: 'INR',
        bankAccount: null,
        ifsc: null,
      },
      evidence: { invoiceNumber: 'Invoice No: NOS-101', total: 'Total Rs 59,000.00' },
    } as unknown as Invoice;

    render(<FieldsTable invoice={invoice} />);

    expect(screen.getByText('NOS-101')).toBeTruthy();
    expect(screen.getByText('Invoice No: NOS-101')).toBeTruthy();
    expect(screen.getByText('\u20B959,000.00')).toBeTruthy();
    expect(screen.getAllByText('Not on the document').length).toBeGreaterThan(0);
  });
});

describe('EmailDraftBox', () => {
  afterEach(cleanup);

  test('shows the vendor email on file as the recipient', () => {
    render(
      <EmailDraftBox
        draft={{ to: 'ap@kaveri.example', subject: 'Invoice KAV-1 is on hold', body: 'Hello' }}
      />,
    );

    expect(screen.getByText('ap@kaveri.example')).toBeTruthy();
    expect(screen.getByText('Subject: Invoice KAV-1 is on hold')).toBeTruthy();
  });

  test('shows no recipient line when the vendor is unknown', () => {
    render(<EmailDraftBox draft={{ to: null, subject: 'Subject line', body: 'Hello' }} />);

    expect(screen.queryByText(/To:/)).toBeNull();
  });
});
