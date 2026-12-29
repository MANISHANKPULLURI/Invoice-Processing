import { describe, expect, test } from 'bun:test';
import { formatPaise } from '../src/utils/money';
import { normalizeGstin, normalizeInvoiceNumber, normalizeText } from '../src/utils/normalize';

describe('money formatting', () => {
  test('formats paise with Indian digit grouping', () => {
    expect(formatPaise(5900000)).toBe('₹59,000.00');
    expect(formatPaise(11800000)).toBe('₹1,18,000.00');
    expect(formatPaise(50000000)).toBe('₹5,00,000.00');
    expect(formatPaise(100000)).toBe('₹1,000.00');
    expect(formatPaise(1)).toBe('₹0.01');
    expect(formatPaise(-150000)).toBe('-₹1,500.00');
  });

  test('is exact at the edges of paise and rupee boundaries', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(99)).toBe('₹0.99');
    expect(formatPaise(100)).toBe('₹1.00');
    expect(formatPaise(101)).toBe('₹1.01');
    expect(formatPaise(-1)).toBe('-₹0.01');
    expect(formatPaise(99999)).toBe('₹999.99');
    expect(formatPaise(100000)).toBe('₹1,000.00');
    expect(formatPaise(9999999)).toBe('₹99,999.99');
    expect(formatPaise(1234567890)).toBe('₹1,23,45,678.90');
    expect(formatPaise(9007199254740991)).toBe('₹9,00,71,99,25,47,409.91');
  });

  test('rejects amounts that are not whole paise', () => {
    expect(() => formatPaise(10.5)).toThrow(RangeError);
    expect(() => formatPaise(Number.NaN)).toThrow(RangeError);
    expect(() => formatPaise(Number.MAX_SAFE_INTEGER + 2)).toThrow(RangeError);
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
