import type { PurchaseOrder } from '../schemas/procurement.schema';

export interface PurchaseOrderRepository {
  list(): Promise<PurchaseOrder[]>;
  findByNumber(poNumber: string): Promise<PurchaseOrder | null>;
  replaceAll(orders: PurchaseOrder[]): Promise<void>;
}
