import type { Settings } from '../schemas/procurement.schema';

export interface SettingsRepository {
  get(): Promise<Settings>;
  update(settings: Settings): Promise<Settings>;
}
