import type Redis from 'ioredis';
import { z } from 'zod';
import type { VendorRepository } from '../interfaces/vendor.repository';
import { vendorSchema, type Vendor } from '../schemas/procurement.schema';
import { parseStored } from './redis-json';

const vendorsSchema = z.array(vendorSchema);

export class RedisVendorRepository implements VendorRepository {
  private readonly key: string;

  constructor(
    private readonly client: Redis,
    prefix: string,
  ) {
    this.key = `${prefix}:vendors`;
  }

  /**
   * Lists all approved vendors.
   */
  async list(): Promise<Vendor[]> {
    const raw = await this.client.get(this.key);
    return raw === null ? [] : parseStored(vendorsSchema, raw, 'vendors');
  }

  /**
   * Replaces the approved vendor list.
   */
  async replaceAll(vendors: Vendor[]): Promise<void> {
    const valid = vendorsSchema.parse(vendors);
    await this.client.set(this.key, JSON.stringify(valid));
  }
}
