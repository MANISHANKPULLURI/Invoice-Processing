import type Redis from 'ioredis';
import type { PdfRepository } from '../interfaces/pdf.repository';
import { deleteByPattern } from './redis-json';

export class RedisPdfRepository implements PdfRepository {
  constructor(
    private readonly client: Redis,
    private readonly prefix: string,
  ) {}

  /**
   * Stores the original PDF for an invoice.
   */
  async save(invoiceId: string, pdf: Buffer): Promise<void> {
    await this.client.set(this.key(invoiceId), pdf);
  }

  /**
   * Returns the original PDF for an invoice.
   */
  async get(invoiceId: string): Promise<Buffer | null> {
    return this.client.getBuffer(this.key(invoiceId));
  }

  /**
   * Deletes the original PDF for an invoice.
   */
  async delete(invoiceId: string): Promise<void> {
    await this.client.del(this.key(invoiceId));
  }

  /**
   * Deletes every stored PDF.
   */
  async deleteAll(): Promise<void> {
    await deleteByPattern(this.client, `${this.prefix}:pdf:*`);
  }

  /**
   * Builds the Redis key for one invoice PDF.
   */
  private key(invoiceId: string): string {
    return `${this.prefix}:pdf:${invoiceId}`;
  }
}
