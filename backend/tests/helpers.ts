import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import type { SeedRepositories } from '../src/interfaces/seed';
import { RedisBatchRepository } from '../src/repositories/redis-batch.repository';
import { RedisInvoiceRepository } from '../src/repositories/redis-invoice.repository';
import { RedisPdfRepository } from '../src/repositories/redis-pdf.repository';
import { RedisPurchaseOrderRepository } from '../src/repositories/redis-purchase-order.repository';
import { RedisSettingsRepository } from '../src/repositories/redis-settings.repository';
import { RedisVendorRepository } from '../src/repositories/redis-vendor.repository';
import { invoiceSchema, type Invoice } from '../src/schemas/workflow.schema';

export interface TestContext {
  prefix: string;
  repos: SeedRepositories;
}

/**
 * Creates isolated repositories backed by Redis under a unique key prefix.
 */
export function createTestContext(): TestContext {
  const client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  const prefix = `test-${randomUUID()}`;
  return {
    prefix,
    repos: {
      vendors: new RedisVendorRepository(client, prefix),
      purchaseOrders: new RedisPurchaseOrderRepository(client, prefix),
      settings: new RedisSettingsRepository(client, prefix),
      invoices: new RedisInvoiceRepository(client, prefix),
      batches: new RedisBatchRepository(client, prefix),
      pdfs: new RedisPdfRepository(client, prefix),
    },
  };
}

/**
 * Deletes every key created by a test context and closes its connection.
 */
export async function cleanupTestContext(context: TestContext): Promise<void> {
  const client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  const keys = await client.keys(`${context.prefix}:*`);
  if (keys.length > 0) {
    await client.del(...keys);
  }
  await client.quit();
}

/**
 * Builds a valid invoice record for repository tests.
 */
export function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return invoiceSchema.parse({
    id: 'inv-1',
    batchId: 'batch-1',
    fileName: 'invoice.pdf',
    fileSizeBytes: 1024,
    sequence: 0,
    submitterName: 'Asha Rao',
    submitterEmail: 'asha@company.example',
    createdAt: '2026-12-20T10:00:00.000Z',
    status: 'QUEUED',
    decision: null,
    reason: null,
    nextAction: null,
    fields: null,
    evidence: null,
    extractionSource: null,
    hasTextLayer: null,
    stages: [],
    checks: [],
    reviews: [],
    audit: [],
    ...overrides,
  });
}
