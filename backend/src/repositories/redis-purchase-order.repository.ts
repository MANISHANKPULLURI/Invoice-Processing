import type Redis from 'ioredis';
import { z } from 'zod';
import type { PurchaseOrderRepository } from '../interfaces/purchase-order.repository';
import { purchaseOrderSchema, type PurchaseOrder } from '../schemas/procurement.schema';
import { parseStored } from './redis-json';

const purchaseOrdersSchema = z.array(purchaseOrderSchema);

export class RedisPurchaseOrderRepository implements PurchaseOrderRepository {
  private readonly key: string;

  constructor(
    private readonly client: Redis,
    prefix: string,
  ) {
    this.key = `${prefix}:purchase-orders`;
  }

  /**
   * Lists all purchase orders.
   */
  async list(): Promise<PurchaseOrder[]> {
    const raw = await this.client.get(this.key);
    return raw === null ? [] : parseStored(purchaseOrdersSchema, raw, 'purchase orders');
  }

  /**
   * Finds a purchase order by its PO number.
   */
  async findByNumber(poNumber: string): Promise<PurchaseOrder | null> {
    const orders = await this.list();
    return orders.find((order) => order.poNumber === poNumber) ?? null;
  }

  /**
   * Replaces the purchase order list.
   */
  async replaceAll(orders: PurchaseOrder[]): Promise<void> {
    const valid = purchaseOrdersSchema.parse(orders);
    await this.client.set(this.key, JSON.stringify(valid));
  }
}
