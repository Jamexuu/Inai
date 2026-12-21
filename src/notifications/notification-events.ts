import notifee, {
  EventType,
  TimestampTrigger,
  TriggerType,
  AlarmType,
  AndroidImportance,
  AndroidCategory,
  Notification,
} from '@notifee/react-native';
import { initializeDatabase } from '@/database/database';
import { useAppStore } from '@/store/app.store';
import { MealType } from '@/types';
import { formatDateToYMD, formatLocalTimeHHMM, parseTo24Hour } from '@/utils/date.utils';

const VALID_MEAL_TYPES: ReadonlySet<string> = new Set(['breakfast', 'lunch', 'dinner', 'snack']);

type NavigateCallback = (route: '/bp' | '/sugar') => void;

const getMedicineService = async () => {
  const mod = await import('@/services/medicine.service');
  return mod.medicineService;
};

const getMealService = async () => {
  const mod = await import('@/services/meal.service');
  return mod.mealService;
};

function stripSnoozePrefix(title?: string): string {
  if (!title) return 'Medicine Reminder';
  return title.replace(/^(\(10m Follow-up\)\s*)+/i, '').trim() || 'Medicine Reminder';
}

async function scheduleSnoozeNotification(original: Notification): Promise<void> {
  const snoozeDate = new Date(Date.now() + 10 * 60 * 1000);
  const cleanTitle = stripSnoozePrefix(original.title);

  const payload = {
    id: `snooze_${Date.now()}`,
    title: `(10m Follow-up) ${cleanTitle}`,
    body: original.body || 'Time for your scheduled routine.',
    data: original.data,
    android: {
      channelId: original.android?.channelId || 'inai_medicine_reminders',
      importance: AndroidImportance.HIGH,
      category: AndroidCategory.REMINDER,
      loopSound: false,
      ongoing: false,
      autoCancel: true,
      pressAction: { id: 'default' },
      actions: original.android?.actions,
    },
    ios: {
      sound: 'default',
      categoryId: original.ios?.categoryId,
    },
  };

  const exactTrigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp: snoozeDate.getTime(),
    alarmManager: {
      type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE,
    },
  };

  try {
    await notifee.createTriggerNotification(payload, exactTrigger);
  } catch (err) {
    console.warn('Exact snooze trigger failed, falling back to standard trigger:', err);
    try {
      await notifee.createTriggerNotification(payload, {
        type: TriggerType.TIMESTAMP,
        timestamp: snoozeDate.getTime(),
      });
    } catch (fallbackErr) {
      console.warn('Failed to schedule fallback snooze notification:', fallbackErr);
    }
  }
}

async function handleNotificationAction(
  actionId: string | undefined,
  notification: Notification | undefined,
  isForeground: boolean,
  onNavigate?: NavigateCallback
): Promise<void> {
  if (!actionId) return;
  const notificationId = notification?.id;

  if (!isForeground) {
    await initializeDatabase();
  }

  if (actionId === 'mark_taken') {
    const medicineId = notification?.data?.medicineId as string | undefined;
    const scheduleId = notification?.data?.scheduleId as string | undefined;
    const rawReminderTime = notification?.data?.reminderTime as string | undefined;

    if (medicineId) {
      try {
        const medicineService = await getMedicineService();
        const todayStr = formatDateToYMD(new Date());
        const timeStr = rawReminderTime
          ? parseTo24Hour(rawReminderTime)
          : formatLocalTimeHHMM(new Date());
        await medicineService.markDose({
          medicineId,
          scheduleId,
          scheduledTime: `${todayStr} ${timeStr}`,
          status: 'taken',
        });
        if (isForeground) {
          useAppStore.getState().triggerRefresh();
        }
      } catch (e) {
        console.warn('Error recording dose from notification action:', e);
      }
    }
    if (notificationId) {
      await notifee.cancelNotification(notificationId);
    }
  } else if (actionId === 'mark_meal_done') {
    const mealId = notification?.data?.mealId as string | undefined;
    const rawMealType = notification?.data?.mealType as string | undefined;
    if (rawMealType && VALID_MEAL_TYPES.has(rawMealType)) {
      try {
        const mealService = await getMealService();
        await mealService.markMeal({
          mealType: rawMealType as MealType,
          status: 'completed',
          mealId,
        });
        if (isForeground) {
          useAppStore.getState().triggerRefresh();
        }
      } catch (e) {
        console.warn('Error recording meal done from notification action:', e);
      }
    }
    if (notificationId) {
      await notifee.cancelNotification(notificationId);
    }
  } else if (actionId === 'snooze_10') {
    if (notificationId) {
      await notifee.cancelNotification(notificationId);
    }
    if (notification) {
      await scheduleSnoozeNotification(notification);
    }
  } else if (actionId === 'open_bp_log') {
    if (notificationId) {
      await notifee.cancelNotification(notificationId);
    }
    if (isForeground && onNavigate) {
      onNavigate('/bp');
    }
  } else if (actionId === 'open_sugar_log') {
    if (notificationId) {
      await notifee.cancelNotification(notificationId);
    }
    if (isForeground && onNavigate) {
      onNavigate('/sugar');
    }
  } else if (actionId === 'dismiss_test') {
    if (notificationId) {
      await notifee.cancelNotification(notificationId);
    }
  }
}

let backgroundRegistered = false;

/**
 * Registers Notifee's headless background event handler at module top-level.
 * Must be called outside any React component so killed-app notification actions work reliably.
 */
export function registerBackgroundNotificationHandler(): void {
  if (backgroundRegistered) return;
  backgroundRegistered = true;

  try {
    notifee.onBackgroundEvent(async ({ type, detail }) => {
      if (type === EventType.ACTION_PRESS) {
        await handleNotificationAction(detail.pressAction?.id, detail.notification, false);
      }
    });
  } catch (e) {
    console.warn('Failed to register background notification handler:', e);
  }
}

/**
 * Subscribes to foreground notification actions and handles cold-start notification taps.
 */
export function setupNotificationEventHandlers(onNavigate?: NavigateCallback): () => void {
  registerBackgroundNotificationHandler();

  // Check if app was launched from a notification action tap
  notifee
    .getInitialNotification()
    .then((initial) => {
      if (!initial) return;
      const actionId = initial.pressAction?.id;
      if (actionId === 'open_bp_log' && onNavigate) {
        onNavigate('/bp');
      } else if (actionId === 'open_sugar_log' && onNavigate) {
        onNavigate('/sugar');
      }
    })
    .catch(() => {});

  const unsubscribeForeground = notifee.onForegroundEvent(async ({ type, detail }) => {
    if (type === EventType.ACTION_PRESS) {
      await handleNotificationAction(detail.pressAction?.id, detail.notification, true, onNavigate);
    }
  });

  return unsubscribeForeground;
}
