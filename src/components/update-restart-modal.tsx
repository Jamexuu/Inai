import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  ActivityIndicator,
} from 'react-native';
import * as Updates from 'expo-updates';
import { useUpdates } from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useTheme } from '@/hooks/use-theme';

interface UpdateRestartModalProps {
  forceVisible?: boolean;
}

export const UpdateRestartModal: React.FC<UpdateRestartModalProps> = ({
  forceVisible = false,
}) => {
  const colors = useTheme();
  const {
    isUpdateAvailable,
    isUpdatePending,
    isDownloading,
  } = useUpdates();

  const [dismissed, setDismissed] = useState(false);
  const [isReloading, setIsReloading] = useState(false);

  // When an update is detected available on the server, fetch it in the background if not yet pending
  useEffect(() => {
    if (isUpdateAvailable && !isUpdatePending && !isDownloading) {
      Updates.fetchUpdateAsync().catch((err) => {
        console.warn('[Updates] Failed to fetch available update:', err);
      });
    }
  }, [isUpdateAvailable, isUpdatePending, isDownloading]);

  const shouldShow = (isUpdatePending || forceVisible) && !dismissed;

  const handleRestart = async () => {
    setIsReloading(true);
    try {
      if (Updates.isEnabled) {
        await Updates.reloadAsync();
      } else {
        console.log('[Updates] Updates is not enabled (e.g. dev mode). Simulated reload.');
        setDismissed(true);
      }
    } catch (error) {
      console.warn('[Updates] Failed to reload application:', error);
      setDismissed(true);
    } finally {
      setIsReloading(false);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
  };

  if (!shouldShow) {
    return null;
  }

  return (
    <Modal
      visible={shouldShow}
      transparent={true}
      animationType="fade"
      accessibilityViewIsModal={true}
      statusBarTranslucent={true}
      onRequestClose={handleDismiss}>
      <View className="flex-1 bg-black/60 justify-center items-center px-4 py-8">
        <View className="w-full max-w-[400px] bg-card dark:bg-card-dark rounded-3xl border-[1.5px] border-subtle-border dark:border-subtle-border-dark p-6 gap-4">
          {/* Header Icon */}
          <View className="w-16 h-16 rounded-2xl bg-sage-tint dark:bg-sage-dark-tint border border-sage/30 items-center justify-center self-center">
            <Ionicons name="sparkles-outline" size={32} color={colors.primary} />
          </View>

          {/* Title & Description */}
          <View className="items-center gap-1.5">
            <Text className="text-[22px] font-bold text-charcoal dark:text-charcoal-dark text-center leading-[28px]">
              Update Ready to Install
            </Text>
            <Text className="text-[15px] font-medium text-umber dark:text-umber-dark text-center leading-[22px]">
              A new version of Inai is ready with improvements for Mom's routine and health graphs. Restart now to apply it immediately.
            </Text>
          </View>

          {/* Key Changes / Reassurance pill */}
          <View className="rounded-2xl bg-surface dark:bg-surface-dark border border-subtle-border dark:border-subtle-border-dark p-3.5 gap-2.5">
            <View className="flex-row items-center gap-2.5">
              <View className="w-8 h-8 rounded-xl bg-sage-tint dark:bg-sage-dark-tint items-center justify-center">
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
              </View>
              <Text className="flex-1 text-[13px] font-semibold text-charcoal dark:text-charcoal-dark">
                Downloaded safely in the background
              </Text>
            </View>
            <View className="flex-row items-center gap-2.5">
              <View className="w-8 h-8 rounded-xl bg-terracotta-tint dark:bg-terracotta-dark-tint items-center justify-center">
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.secondary} />
              </View>
              <Text className="flex-1 text-[13px] font-semibold text-charcoal dark:text-charcoal-dark">
                All medicine and meal records stay safe and offline
              </Text>
            </View>
          </View>

          {/* Actions */}
          <View className="gap-2.5 pt-1">
            <PrimaryButton
              label={isReloading ? 'Restarting Inai...' : 'Restart Now'}
              icon={
                isReloading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
                )
              }
              variant="primary"
              disabled={isReloading}
              onPress={handleRestart}
              className="min-h-[50px]"
            />
            <PrimaryButton
              label="Later"
              variant="ghost"
              disabled={isReloading}
              onPress={handleDismiss}
              className="min-h-[44px]"
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

