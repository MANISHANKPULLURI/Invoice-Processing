import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  DEFAULT_SETTINGS,
  type PurchaseOrder,
  type Vendor,
} from '../src/schemas/procurement.schema';
import type { Batch } from '../src/schemas/workflow.schema';
import { cleanupTestContext, createTestContext, makeInvoice, type TestContext } from './helpers';

let context: TestContext;

beforeAll(() => {
  context = createTestContext();
});

afterAll(async () => {
  await cleanupTestContext(context);
});

describe('invoice repository', () => {
  test('creates, reads, updates and lists invoices', async () => {
    const invoice = makeInvoice();
    await context.repos.invoices.create(invoice);

    expect(await context.repos.invoices.getById('inv-1')).toEqual(invoice);

    await context.repos.invoices.update({ ...invoice, status: 'EXTRACTING' });
    expect((await context.repos.invoices.getById('inv-1'))?.status).toBe('EXTRACTING');

    await context.repos.invoices.create(makeInvoice({ id: 'inv-2', sequence: 1 }));
    const ids = (await context.repos.invoices.list()).map((row) => row.id).sort();
    expect(ids).toEqual(['inv-1', 'inv-2']);

    await context.repos.invoices.deleteAll();
    expect(await context.repos.invoices.list()).toEqual([]);
    expect(await context.repos.invoices.getById('inv-1')).toBeNull();
  });
});

describe('batch repository', () => {
  test('creates and reads batches', async () => {
    const batch: Batch = {
      id: 'batch-1',
      submitterName: 'Asha Rao',
      submitterEmail: 'asha@company.example',
      createdAt: '2026-12-20T10:00:00.000Z',
      totalBytes: 2048,
      invoiceIds: ['inv-1'],
    };
    await context.repos.batches.create(batch);

    expect(await context.repos.batches.getById('batch-1')).toEqual(batch);
    expect(await context.repos.batches.list()).toEqual([batch]);

    await context.repos.batches.deleteAll();
    expect(await context.repos.batches.getById('batch-1')).toBeNull();
  });
});

describe('pdf repository', () => {
  test('stores and returns the original PDF bytes', async () => {
    const pdf = Buffer.from('%PDF-1.4 sample bytes');
    await context.repos.pdfs.save('inv-1', pdf);

    const stored = await context.repos.pdfs.get('inv-1');
    expect(stored?.equals(pdf)).toBe(true);

    await context.repos.pdfs.delete('inv-1');
    expect(await context.repos.pdfs.get('inv-1')).toBeNull();

    await context.repos.pdfs.save('inv-2', pdf);
    await context.repos.pdfs.save('inv-3', pdf);
    await context.repos.pdfs.deleteAll();
    expect(await context.repos.pdfs.get('inv-2')).toBeNull();
    expect(await context.repos.pdfs.get('inv-3')).toBeNull();
  });
});

describe('vendor, purchase order and settings repositories', () => {
  test('replaces and lists vendors', async () => {
    const vendors: Vendor[] = [
      {
        id: 'nimbus',
        name: 'Nimbus Office Supplies',
        gstin: '36AABCN1234F1Z5',
        email: 'billing@nimbus.example',
        phone: '+91-9000000001',
        bankAccount: '100000000001',
        ifsc: 'TEST0000001',
      },
    ];
    await context.repos.vendors.replaceAll(vendors);

    expect(await context.repos.vendors.list()).toEqual(vendors);
  });

  test('replaces, lists and finds purchase orders', async () => {
    const order: PurchaseOrder = {
      poNumber: 'PO-1001',
      vendorId: 'nimbus',
      items: [{ description: 'Office chair', quantity: 10, unitRatePaise: 500000 }],
      totalPaise: 5900000,
      allowExtraCharges: false,
    };
    const orders = [order];
    await context.repos.purchaseOrders.replaceAll(orders);

    expect(await context.repos.purchaseOrders.list()).toEqual(orders);
    expect(await context.repos.purchaseOrders.findByNumber('PO-1001')).toEqual(order);
    expect(await context.repos.purchaseOrders.findByNumber('PO-9999')).toBeNull();
  });

  test('returns defaults until settings are updated', async () => {
    expect(await context.repos.settings.get()).toEqual(DEFAULT_SETTINGS);

    const updated = { ...DEFAULT_SETTINGS, approvalLimitPaise: 100000000 };
    expect(await context.repos.settings.update(updated)).toEqual(updated);
    expect(await context.repos.settings.get()).toEqual(updated);
  });
});
