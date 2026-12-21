import '../global.css';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StatusBar as RNStatusBar, Text, View } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, ThemeProvider, useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { Ionicons } from '@expo/vector-icons';

import AppTabs from '@/components/app-tabs';
import { initializeDatabase } from '@/database/database';
import { seedInitialDataIfEmpty } from '@/database/seed';
import { useAppStore } from '@/store/app.store';
import {
  registerBackgroundNotificationHandler,
  setupNotificationEventHandlers,
} from '@/notifications';
import { PermissionPromptModal } from '@/components/permission-prompt-modal';
import { UserNameModal } from '@/components/user-name-modal';
import { UpdateRestartModal } from '@/components/update-restart-modal';
import { PrimaryButton } from '@/components/ui';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

// Register Notifee headless background handler at module top-level (outside React lifecycle)
registerBackgroundNotificationHandler();

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const router = useRouter();
  const setDatabaseReady = useAppStore((state) => state.setDatabaseReady);
  const setThemeMode = useAppStore((state) => state.setThemeMode);
  const setUserName = useAppStore((state) => state.setUserName);
  const refreshTodayDate = useAppStore((state) => state.refreshTodayDate);

  const [ready, setReady] = useState(false);
  const [dbInitError, setDbInitError] = useState<string | null>(null);
  const [showNameModal, setShowNameModal] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);

  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = Colors[isDark ? 'dark' : 'light'];

  const prepare = useCallback(async () => {
    setDbInitError(null);
    try {
      await initializeDatabase();
      await seedInitialDataIfEmpty();

      // Database is ready immediately — do not block UI on reminder syncs
      setDatabaseReady(true);

      const { settingsService } = await import('@/services/settings.service');
      const savedTheme = await settingsService.getThemeMode();
      setThemeMode(savedTheme);

      const { userProfileService } = await import('@/services/user-profile.service');
      const profile = await userProfileService.getUserProfile();
      if (profile && profile.name.trim()) {
        setUserName(profile.nickname || profile.name);

        const hasDecided = await settingsService.hasPromptedPermissions();
        if (!hasDecided) {
          const { notificationProvider } = await import('@/notifications');
          const perms = await notificationProvider.checkAlarmPermissions();
          if (!perms.notificationsPermitted) {
            setShowPermissionModal(true);
          } else {
            await settingsService.markPermissionsPromptDecided();
          }
        }
      } else {
        setShowNameModal(true);
      }

      // Sync reminders asynchronously after startup so splash dismissal is never blocked
      (async () => {
        try {
          const { medicineService } = await import('@/services/medicine.service');
          const { mealService } = await import('@/services/meal.service');
          const { bloodPressureService } = await import('@/services/blood-pressure.service');
          const { bloodSugarService } = await import('@/services/blood-sugar.service');
          await medicineService.syncAllMedicineReminders();
          await mealService.syncAllMealReminders();
          await bloodPressureService.syncAllBPReminders();
          await bloodSugarService.syncAllSugarReminders();
        } catch (syncErr) {
          if (__DEV__) {
            console.warn('Non-blocking reminder sync error:', syncErr);
          }
        }
      })();
    } catch (e) {
      console.warn('Error during app startup preparation:', e);
      setDbInitError("We couldn't open your local health database. Please try again.");
    } finally {
      setReady(true);
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, [setDatabaseReady, setThemeMode, setUserName]);

  useEffect(() => {
    const unsubscribeNotifications = setupNotificationEventHandlers((route) => {
      router.push(route);
    });

    prepare();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshTodayDate();
      }
    });

    return () => {
      unsubscribeNotifications();
      appStateSub.remove();
    };
  }, [prepare, refreshTodayDate, router]);

  const handleSaveName = async (name: string) => {
    try {
      const { userProfileService } = await import('@/services/user-profile.service');
      await userProfileService.saveUserName(name);
      setUserName(name);
    } catch (e) {
      console.warn('Failed to save user name on onboarding:', e);
    } finally {
      setShowNameModal(false);

      try {
        const { settingsService } = await import('@/services/settings.service');
        const hasDecided = await settingsService.hasPromptedPermissions();
        if (!hasDecided) {
          const { notificationProvider } = await import('@/notifications');
          const perms = await notificationProvider.checkAlarmPermissions();
          if (!perms.notificationsPermitted) {
            setShowPermissionModal(true);
          } else {
            await settingsService.markPermissionsPromptDecided();
          }
        }
      } catch (e) {
        console.warn('Failed to check permissions after name onboarding:', e);
      }
    }
  };

  return (
    <SafeAreaProvider>
      <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <RNStatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
          translucent={false}
          hidden={false}
        />
        <ExpoStatusBar style={isDark ? 'light' : 'dark'} hidden={false} />
        <View
          style={{ backgroundColor: colors.background }}
          className={`flex-1 ${isDark ? 'dark bg-canvas-dark' : 'bg-canvas'}`}>
          {ready ? (
            dbInitError ? (
              <View className="flex-1 items-center justify-center px-6 gap-4">
                <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
                <Text className="text-xl font-bold text-charcoal dark:text-charcoal-dark text-center">
                  Unable to Start Inai
                </Text>
                <Text className="text-base font-medium text-umber dark:text-umber-dark text-center leading-6">
                  {dbInitError}
                </Text>
                <PrimaryButton
                  label="Try Again"
                  icon={<Ionicons name="refresh" size={18} color={colors.primaryText} />}
                  variant="primary"
                  onPress={prepare}
                  className="min-h-[48px] px-6 mt-2"
                />
              </View>
            ) : (
              <>
                <AppTabs />
                <UserNameModal
                  visible={showNameModal}
                  canDismiss={false}
                  onSave={handleSaveName}
                />
                <PermissionPromptModal
                  visible={showPermissionModal && !showNameModal}
                  onAllow={() => setShowPermissionModal(false)}
                  onDeny={() => setShowPermissionModal(false)}
                />
                <UpdateRestartModal />
              </>
            )
          ) : null}
        </View>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
