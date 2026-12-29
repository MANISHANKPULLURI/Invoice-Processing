import type Redis from 'ioredis';
import type { BatchRepository } from '../interfaces/batch.repository';
import { batchSchema, type Batch } from '../schemas/workflow.schema';
import { parseStored } from './redis-json';

export class RedisBatchRepository implements BatchRepository {
  private readonly key: string;

  constructor(
    private readonly client: Redis,
    prefix: string,
  ) {
    this.key = `${prefix}:batches`;
  }

  /**
   * Stores a new batch.
   */
  async create(batch: Batch): Promise<void> {
    const valid = batchSchema.parse(batch);
    await this.client.hset(this.key, valid.id, JSON.stringify(valid));
  }

  /**
   * Finds a batch by its id.
   */
  async getById(id: string): Promise<Batch | null> {
    const raw = await this.client.hget(this.key, id);
    return raw === null || raw === undefined ? null : parseStored(batchSchema, raw, `batch ${id}`);
  }

  /**
   * Deletes one batch by its id.
   */
  async delete(id: string): Promise<void> {
    await this.client.hdel(this.key, id);
  }

  /**
   * Lists all batches.
   */
  async list(): Promise<Batch[]> {
    const entries = await this.client.hgetall(this.key);
    return Object.values(entries).map((raw) => parseStored(batchSchema, raw, 'batch'));
  }

  /**
   * Deletes every batch.
   */
  async deleteAll(): Promise<void> {
    await this.client.del(this.key);
  }
}
