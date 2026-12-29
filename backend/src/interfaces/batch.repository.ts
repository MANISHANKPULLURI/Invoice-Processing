import type { Batch } from '../schemas/workflow.schema';

export interface BatchRepository {
  create(batch: Batch): Promise<void>;
  getById(id: string): Promise<Batch | null>;
  delete(id: string): Promise<void>;
  list(): Promise<Batch[]>;
  deleteAll(): Promise<void>;
}
