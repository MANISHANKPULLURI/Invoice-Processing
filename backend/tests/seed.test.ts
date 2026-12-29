import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { seedDemoData, seedIfEmpty } from '../src/repositories/seed';
import { DEFAULT_SETTINGS } from '../src/schemas/procurement.schema';
import { cleanupTestContext, createTestContext, makeInvoice, type TestContext } from './helpers';

let context: TestContext;

beforeAll(() => {
  context = createTestContext();
});

afterAll(async () => {
  await cleanupTestContext(context);
});

describe('seed data', () => {
  beforeEach(async () => {
    await context.repos.invoices.deleteAll();
    await context.repos.batches.deleteAll();
    await context.repos.pdfs.deleteAll();
    await context.repos.vendors.replaceAll([]);
    await context.repos.purchaseOrders.replaceAll([]);
  });

  test('seedIfEmpty loads vendors, POs, settings and approved history once', async () => {
    expect(await seedIfEmpty(context.repos)).toBe(true);

    const vendors = await context.repos.vendors.list();
    const orders = await context.repos.purchaseOrders.list();
    const invoices = await context.repos.invoices.list();
    const batches = await context.repos.batches.list();

    expect(vendors.map((vendor) => vendor.name)).toEqual([
      'Nimbus Office Supplies',
      'Kaveri Packaging',
      'Orion IT Services',
      'Deccan Facility Care',
      'Sahyadri Industrial Tools',
    ]);
    expect(orders.map((order) => order.poNumber)).toEqual([
      'PO-1001',
      'PO-1002',
      'PO-1003',
      'PO-1004',
      'PO-1005',
    ]);
    expect(await context.repos.settings.get()).toEqual(DEFAULT_SETTINGS);
    expect(invoices.map((invoice) => invoice.fields?.invoiceNumber).sort()).toEqual([
      'DFC-070',
      'INV-0045',
    ]);
    expect(batches).toHaveLength(1);

    expect(await seedIfEmpty(context.repos)).toBe(false);
    expect(await context.repos.invoices.list()).toHaveLength(2);
    expect(await context.repos.vendors.list()).toHaveLength(5);
  });

  test('seeded history matches the brief', async () => {
    await seedDemoData(context.repos);
    const invoices = await context.repos.invoices.list();
    const inv45 = invoices.find((invoice) => invoice.fields?.invoiceNumber === 'INV-0045');
    const dfc70 = invoices.find((invoice) => invoice.fields?.invoiceNumber === 'DFC-070');

    expect(inv45?.decision).toBe('APPROVE');
    expect(inv45?.fields?.total).toBe(3540000);
    expect(inv45?.fields?.invoiceDate).toBe('2026-12-05');
    expect(inv45?.fields?.poNumber).toBe('PO-1003');
    expect(dfc70?.fields?.total).toBe(8260000);
    expect(dfc70?.fields?.lineItems[0]?.quantity).toBe(70);
    expect(dfc70?.fields?.poNumber).toBe('PO-1004');
  });

  test('seedDemoData clears run data and restores defaults', async () => {
    await seedDemoData(context.repos);
    await context.repos.invoices.create(makeInvoice({ id: 'inv-extra' }));
    await context.repos.settings.update({ ...DEFAULT_SETTINGS, approvalLimitPaise: 1 });

    await seedDemoData(context.repos);

    const invoices = await context.repos.invoices.list();
    expect(invoices.map((invoice) => invoice.id).sort()).toEqual(['hist-dfc-070', 'hist-inv-0045']);
    expect(await context.repos.settings.get()).toEqual(DEFAULT_SETTINGS);
  });
});
