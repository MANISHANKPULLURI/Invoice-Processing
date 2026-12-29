import type Redis from 'ioredis';
import type { SeedRepositories } from '../interfaces/seed';
import { RedisBatchRepository } from '../repositories/redis-batch.repository';
import { RedisInvoiceRepository } from '../repositories/redis-invoice.repository';
import { RedisPdfRepository } from '../repositories/redis-pdf.repository';
import { RedisPurchaseOrderRepository } from '../repositories/redis-purchase-order.repository';
import { RedisSettingsRepository } from '../repositories/redis-settings.repository';
import { RedisVendorRepository } from '../repositories/redis-vendor.repository';

/**
 * Builds the Redis repository set under one key prefix.
 */
export function createRepositories(client: Redis, prefix: string): SeedRepositories {
  return {
    vendors: new RedisVendorRepository(client, prefix),
    purchaseOrders: new RedisPurchaseOrderRepository(client, prefix),
    settings: new RedisSettingsRepository(client, prefix),
    invoices: new RedisInvoiceRepository(client, prefix),
    batches: new RedisBatchRepository(client, prefix),
    pdfs: new RedisPdfRepository(client, prefix),
  };
}
