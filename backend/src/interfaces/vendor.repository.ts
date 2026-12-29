import type { Vendor } from '../schemas/procurement.schema';

export interface VendorRepository {
  list(): Promise<Vendor[]>;
  replaceAll(vendors: Vendor[]): Promise<void>;
}
