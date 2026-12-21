import { ISettingsRepository, settingsRepository } from '@/repositories';

export type AppThemeMode = 'light' | 'dark';

export class SettingsService {
  constructor(private readonly repo: ISettingsRepository = settingsRepository) {}

  async getSetting(key: string): Promise<string | null> {
    try {
      return await this.repo.get(key);
    } catch (e) {
      if (__DEV__) console.warn('Failed to read setting:', key, e);
      return null;
    }
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.repo.set(key, value);
  }

  async deleteSetting(key: string): Promise<void> {
    await this.repo.delete(key);
  }

  async getThemeMode(): Promise<AppThemeMode> {
    const val = await this.getSetting('theme_mode');
    if (val === 'dark') {
      return 'dark';
    }
    return 'light';
  }

  async setThemeMode(mode: AppThemeMode): Promise<void> {
    await this.setSetting('theme_mode', mode);
  }

  async hasPromptedPermissions(): Promise<boolean> {
    const val = await this.getSetting('permissions_prompt_decided');
    return val === 'true';
  }

  async markPermissionsPromptDecided(): Promise<void> {
    await this.setSetting('permissions_prompt_decided', 'true');
  }
}

export const settingsService = new SettingsService();
