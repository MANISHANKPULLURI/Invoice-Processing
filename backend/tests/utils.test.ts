import { describe, expect, test } from 'bun:test';
import { formatPaise } from '../src/utils/money';
import { normalizeGstin, normalizeInvoiceNumber, normalizeText } from '../src/utils/normalize';

describe('money formatting', () => {
  test('formats paise with Indian digit grouping', () => {
    expect(formatPaise(5900000)).toBe('Rs 59,000.00');
    expect(formatPaise(11800000)).toBe('Rs 1,18,000.00');
    expect(formatPaise(50000000)).toBe('Rs 5,00,000.00');
    expect(formatPaise(100000)).toBe('Rs 1,000.00');
    expect(formatPaise(1)).toBe('Rs 0.01');
    expect(formatPaise(-150000)).toBe('-Rs 1,500.00');
  });
});

describe('normalisation', () => {
  test('normalises invoice numbers into letter and digit groups', () => {
    expect(normalizeInvoiceNumber('INV-0045')).toBe('INV45');
    expect(normalizeInvoiceNumber('INV/45')).toBe('INV45');
    expect(normalizeInvoiceNumber('inv 0045')).toBe('INV45');
    expect(normalizeInvoiceNumber('INV-00045')).toBe('INV45');
    expect(normalizeInvoiceNumber('AB-0012-CD-0300')).toBe('AB12CD300');
    expect(normalizeInvoiceNumber('INV-000')).toBe('INV0');
    expect(normalizeInvoiceNumber('///')).toBe('');
  });

  test('lowercases and collapses spaces and uppercases GSTIN', () => {
    expect(normalizeText('  Office   Chair ')).toBe('office chair');
    expect(normalizeGstin('36 aabcn 1234 f1z5')).toBe('36AABCN1234F1Z5');
  });
});
