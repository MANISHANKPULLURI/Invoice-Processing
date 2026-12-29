import type Redis from 'ioredis';
import type { SettingsRepository } from '../interfaces/settings.repository';
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from '../schemas/procurement.schema';
import { parseStored } from './redis-json';

export class RedisSettingsRepository implements SettingsRepository {
  private readonly key: string;

  constructor(
    private readonly client: Redis,
    prefix: string,
  ) {
    this.key = `${prefix}:settings`;
  }

  /**
   * Returns the stored settings or the defaults.
   */
  async get(): Promise<Settings> {
    const raw = await this.client.get(this.key);
    return raw === null ? { ...DEFAULT_SETTINGS } : parseStored(settingsSchema, raw, 'settings');
  }

  /**
   * Validates and stores new settings.
   */
  async update(settings: Settings): Promise<Settings> {
    const valid = settingsSchema.parse(settings);
    await this.client.set(this.key, JSON.stringify(valid));
    return valid;
  }
}
