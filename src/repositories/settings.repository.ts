import { getDatabase } from '@/database/database';

export interface ISettingsRepository {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export class SettingsRepository implements ISettingsRepository {
  async get(key: string): Promise<string | null> {
    const db = getDatabase();
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?;',
      [key]
    );
    return row ? row.value : null;
  }

  async set(key: string, value: string): Promise<void> {
    const db = getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
      [key, value, now]
    );
  }

  async delete(key: string): Promise<void> {
    const db = getDatabase();
    await db.runAsync('DELETE FROM app_settings WHERE key = ?;', [key]);
  }
}

export const settingsRepository = new SettingsRepository();
