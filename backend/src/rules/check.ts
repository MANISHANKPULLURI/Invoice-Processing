import type { CheckResult } from '../schemas/decision.schema';
import type { InvoiceFields } from '../schemas/invoice.schema';
import type { PurchaseOrder, Settings, Vendor } from '../schemas/procurement.schema';
import type { Invoice } from '../schemas/workflow.schema';

export interface CheckContext {
  invoiceId: string;
  fields: InvoiceFields;
  hasTextLayer: boolean;
  textLayer: string | null;
  vendors: Vendor[];
  purchaseOrders: PurchaseOrder[];
  invoices: Invoice[];
  settings: Settings;
}

export interface Check {
  code: string;
  run(context: CheckContext): CheckResult;
}
