import { IUserProfileRepository, userProfileRepository } from '@/repositories';
import { UserProfile } from '@/types';
import { settingsService } from './settings.service';

export class UserProfileService {
  constructor(
    private readonly repo: IUserProfileRepository = userProfileRepository
  ) {}

  async getUserProfile(): Promise<UserProfile | null> {
    try {
      return await this.repo.getProfile();
    } catch (e) {
      if (__DEV__) console.warn('Failed to fetch user profile:', e);
      return null;
    }
  }

  async hasProfile(): Promise<boolean> {
    const profile = await this.getUserProfile();
    return Boolean(profile && profile.name.trim().length > 0);
  }

  async getUserName(): Promise<string> {
    const profile = await this.getUserProfile();
    if (profile && profile.name.trim()) {
      return profile.nickname?.trim() || profile.name.trim();
    }
    // Legacy fallback for installs created before user_profiles table
    const settingName = await settingsService.getSetting('user_name');
    if (settingName && settingName.trim()) {
      return settingName.trim();
    }
    return 'Mom';
  }

  async saveUserName(name: string, nickname?: string): Promise<UserProfile> {
    const cleanName = name ? name.trim() : '';
    if (!cleanName) {
      throw new Error('User name is required');
    }
    const cleanNickname = nickname?.trim();
    return this.repo.saveProfile(cleanName, cleanNickname);
  }

  async deleteUserProfile(): Promise<void> {
    await this.repo.deleteProfile();
    await settingsService.deleteSetting('user_name').catch(() => {});
  }
}

export const userProfileService = new UserProfileService();
