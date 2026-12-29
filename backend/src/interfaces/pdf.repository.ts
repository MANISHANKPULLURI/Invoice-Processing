export interface PdfRepository {
  save(invoiceId: string, pdf: Buffer): Promise<void>;
  get(invoiceId: string): Promise<Buffer | null>;
  delete(invoiceId: string): Promise<void>;
  deleteAll(): Promise<void>;
}
