import { create } from 'zustand';
import { AppThemeMode, settingsService } from '@/services/settings.service';
import { syncAppTheme } from '@/utils/theme.utils';
import { formatDateToYMD } from '@/utils/date.utils';

interface AppState {
  selectedDate: string; // Local YYYY-MM-DD
  isDatabaseReady: boolean;
  refreshTrigger: number;
  isAddModalVisible: boolean;
  selectedMedicineId: string | null;
  themeMode: AppThemeMode;
  userName: string;
  hasProfile: boolean;

  // Actions
  setSelectedDate: (date: string) => void;
  refreshTodayDate: () => void;
  setDatabaseReady: (ready: boolean) => void;
  triggerRefresh: () => void;
  setAddModalVisible: (visible: boolean) => void;
  setSelectedMedicineId: (id: string | null) => void;
  setThemeMode: (mode: AppThemeMode) => void;
  setUserName: (name: string) => void;
  setHasProfile: (has: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  selectedDate: formatDateToYMD(),
  isDatabaseReady: false,
  refreshTrigger: 0,
  isAddModalVisible: false,
  selectedMedicineId: null,
  themeMode: 'light',
  userName: 'Mom',
  hasProfile: false,

  setSelectedDate: (date: string) => set({ selectedDate: date }),
  refreshTodayDate: () => set({ selectedDate: formatDateToYMD() }),
  setDatabaseReady: (ready: boolean) => set({ isDatabaseReady: ready }),
  triggerRefresh: () => set((state) => ({ refreshTrigger: state.refreshTrigger + 1 })),
  setAddModalVisible: (visible: boolean) => set({ isAddModalVisible: visible }),
  setSelectedMedicineId: (id: string | null) => set({ selectedMedicineId: id }),
  setUserName: (name: string) => {
    const trimmed = name.trim();
    set({ userName: trimmed || 'Mom', hasProfile: trimmed.length > 0 });
  },
  setHasProfile: (has: boolean) => set({ hasProfile: has }),
  setThemeMode: (mode: AppThemeMode) => {
    set({ themeMode: mode });
    syncAppTheme(mode);
    settingsService.setThemeMode(mode).catch((e) => {
      console.warn('Failed to persist theme mode:', e);
    });
  },
}));
