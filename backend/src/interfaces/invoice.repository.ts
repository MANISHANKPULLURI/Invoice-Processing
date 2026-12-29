import type { Invoice } from '../schemas/workflow.schema';

export interface InvoiceRepository {
  create(invoice: Invoice): Promise<void>;
  getById(id: string): Promise<Invoice | null>;
  update(invoice: Invoice): Promise<void>;
  delete(id: string): Promise<void>;
  list(): Promise<Invoice[]>;
  deleteAll(): Promise<void>;
}
