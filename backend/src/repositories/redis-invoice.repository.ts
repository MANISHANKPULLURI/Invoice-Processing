import type Redis from 'ioredis';
import type { InvoiceRepository } from '../interfaces/invoice.repository';
import { invoiceSchema, type Invoice } from '../schemas/workflow.schema';
import { parseStored } from './redis-json';

export class RedisInvoiceRepository implements InvoiceRepository {
  private readonly key: string;

  constructor(
    private readonly client: Redis,
    prefix: string,
  ) {
    this.key = `${prefix}:invoices`;
  }

  /**
   * Stores a new invoice.
   */
  async create(invoice: Invoice): Promise<void> {
    await this.save(invoice);
  }

  /**
   * Finds an invoice by its id.
   */
  async getById(id: string): Promise<Invoice | null> {
    const raw = await this.client.hget(this.key, id);
    return raw === null || raw === undefined
      ? null
      : parseStored(invoiceSchema, raw, `invoice ${id}`);
  }

  /**
   * Overwrites an existing invoice.
   */
  async update(invoice: Invoice): Promise<void> {
    await this.save(invoice);
  }

  /**
   * Deletes one invoice by its id.
   */
  async delete(id: string): Promise<void> {
    await this.client.hdel(this.key, id);
  }

  /**
   * Lists all invoices.
   */
  async list(): Promise<Invoice[]> {
    const entries = await this.client.hgetall(this.key);
    return Object.values(entries).map((raw) => parseStored(invoiceSchema, raw, 'invoice'));
  }

  /**
   * Deletes every invoice.
   */
  async deleteAll(): Promise<void> {
    await this.client.del(this.key);
  }

  /**
   * Validates an invoice and stores it in the invoices hash.
   */
  private async save(invoice: Invoice): Promise<void> {
    const valid = invoiceSchema.parse(invoice);
    await this.client.hset(this.key, valid.id, JSON.stringify(valid));
  }
}
