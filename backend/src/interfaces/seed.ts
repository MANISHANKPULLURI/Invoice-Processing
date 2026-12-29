import type { BatchRepository } from './batch.repository';
import type { InvoiceRepository } from './invoice.repository';
import type { PdfRepository } from './pdf.repository';
import type { PurchaseOrderRepository } from './purchase-order.repository';
import type { SettingsRepository } from './settings.repository';
import type { VendorRepository } from './vendor.repository';

export interface SeedRepositories {
  vendors: VendorRepository;
  purchaseOrders: PurchaseOrderRepository;
  settings: SettingsRepository;
  invoices: InvoiceRepository;
  batches: BatchRepository;
  pdfs: PdfRepository;
}
