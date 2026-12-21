import {
  IBloodSugarRepository,
  BloodSugarRepository,
  IReminderRepository,
  reminderRepository,
} from '@/repositories';
import { BloodSugarLog, BloodSugarContext } from '@/types';
import { notificationProvider, INotificationProvider } from '@/notifications';
import { formatDateToYMD, generateUniqueId } from '@/utils/date.utils';

export interface SugarAverageResult {
  average: number | null;
  count: number;
}

export interface SugarReminderConfig {
  id: string;
  label: string;
  reminderTime: string;
  enabled: boolean;
}

const DEFAULT_SUGAR_REMINDERS: SugarReminderConfig[] = [
  {
    id: 'fasting',
    label: 'Morning Fasting Check',
    reminderTime: '07:30',
    enabled: true,
  },
  {
    id: 'post_dinner',
    label: 'Post-Dinner Glucose Check',
    reminderTime: '20:00',
    enabled: true,
  },
];

export class BloodSugarService {
  constructor(
    private readonly sugarRepo: IBloodSugarRepository = new BloodSugarRepository(),
    private readonly notifier: INotificationProvider = notificationProvider,
    private readonly remindersRepo: IReminderRepository = reminderRepository
  ) {}

  async getAllLogs(): Promise<BloodSugarLog[]> {
    return this.sugarRepo.getAll();
  }

  async getTodayLogs(datePrefix?: string): Promise<BloodSugarLog[]> {
    const prefix = datePrefix || formatDateToYMD();
    if (this.sugarRepo.getByDate) {
      return this.sugarRepo.getByDate(prefix);
    }
    const all = await this.sugarRepo.getAll();
    return all.filter((l) => formatDateToYMD(new Date(l.loggedAt)) === prefix);
  }

  async getLatestLog(): Promise<BloodSugarLog | null> {
    const logs = await this.sugarRepo.getAll();
    return logs[0] || null;
  }

  async addLog(params: {
    level: number;
    context: BloodSugarContext;
    loggedAt?: string;
    notes?: string;
  }): Promise<BloodSugarLog> {
    const id = generateUniqueId('sugar');
    const loggedAt = params.loggedAt || new Date().toISOString();

    return this.sugarRepo.create({
      id,
      level: Math.round(params.level),
      context: params.context,
      loggedAt,
      notes: params.notes?.trim() || undefined,
    });
  }

  async updateLog(log: BloodSugarLog): Promise<BloodSugarLog> {
    return this.sugarRepo.update(log);
  }

  async deleteLog(id: string): Promise<void> {
    return this.sugarRepo.delete(id);
  }

  // ----------------------------------------------------
  // Statistical Calculations (Weekly, Monthly, Today)
  // ----------------------------------------------------

  calculateWeeklyAverage(
    logs: BloodSugarLog[],
    referenceDate: Date = new Date()
  ): SugarAverageResult {
    const ref = new Date(referenceDate);
    const day = ref.getDay();
    const diffToMonday = (day === 0 ? -6 : 1) - day;
    const startOfWeek = new Date(ref);
    startOfWeek.setDate(ref.getDate() + diffToMonday);
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    const weekLogs = logs.filter((log) => {
      const logDate = new Date(log.loggedAt);
      return logDate >= startOfWeek && logDate <= endOfWeek;
    });

    if (weekLogs.length === 0) {
      return { average: null, count: 0 };
    }

    const total = weekLogs.reduce((acc, curr) => acc + curr.level, 0);
    return {
      average: Math.round(total / weekLogs.length),
      count: weekLogs.length,
    };
  }

  calculateMonthlyAverage(
    logs: BloodSugarLog[],
    referenceDate: Date = new Date()
  ): SugarAverageResult {
    const ref = new Date(referenceDate);
    const startOfMonth = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
    const endOfMonth = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);

    const monthLogs = logs.filter((log) => {
      const logDate = new Date(log.loggedAt);
      return logDate >= startOfMonth && logDate <= endOfMonth;
    });

    if (monthLogs.length === 0) {
      return { average: null, count: 0 };
    }

    const total = monthLogs.reduce((acc, curr) => acc + curr.level, 0);
    return {
      average: Math.round(total / monthLogs.length),
      count: monthLogs.length,
    };
  }

  calculateTodayAverage(
    logs: BloodSugarLog[],
    referenceDate: Date = new Date()
  ): SugarAverageResult {
    const todayStr = formatDateToYMD(referenceDate);
    const todayLogs = logs.filter((log) => formatDateToYMD(new Date(log.loggedAt)) === todayStr);

    if (todayLogs.length === 0) {
      return { average: null, count: 0 };
    }

    const total = todayLogs.reduce((acc, curr) => acc + curr.level, 0);
    return {
      average: Math.round(total / todayLogs.length),
      count: todayLogs.length,
    };
  }

  // ----------------------------------------------------
  // Sugar Reminders & Alarms
  // ----------------------------------------------------

  private async upsertSugarReminderRow(
    id: string,
    reminderTime: string,
    enabled: boolean,
    label?: string
  ): Promise<string> {
    const title =
      label ||
      (id === 'fasting'
        ? 'Morning Fasting Check'
        : id === 'post_dinner'
        ? 'Post-Dinner Glucose Check'
        : 'Blood Sugar Check');

    await this.remindersRepo.upsert({
      id: `sugar_reminder_${id}`,
      entityType: 'sugar_reminder',
      entityId: id,
      notificationId: `sugar_check_${id}`,
      triggerTime: reminderTime,
      title,
      body: 'Time to check and record your blood sugar.',
      status: enabled ? 'active' : 'disabled',
    });

    return title;
  }

  async getSugarReminders(): Promise<SugarReminderConfig[]> {
    try {
      const rows = await this.remindersRepo.getByEntityType('sugar_reminder');

      if (rows.length === 0) {
        for (const def of DEFAULT_SUGAR_REMINDERS) {
          await this.upsertSugarReminderRow(def.id, def.reminderTime, def.enabled, def.label);
        }
        return DEFAULT_SUGAR_REMINDERS;
      }

      return rows.map((r) => ({
        id: r.entity_id,
        label: r.title,
        reminderTime: r.trigger_time,
        enabled: r.status === 'active',
      }));
    } catch (e) {
      if (__DEV__) console.warn('Error fetching Sugar reminders from db:', e);
      return DEFAULT_SUGAR_REMINDERS;
    }
  }

  async saveSugarReminder(
    id: string,
    reminderTime: string,
    enabled: boolean,
    label?: string
  ): Promise<void> {
    const title = await this.upsertSugarReminderRow(id, reminderTime, enabled, label);

    if (enabled) {
      try {
        await this.notifier.scheduleSugarReminder({
          id,
          label: title,
          reminderTime,
        });
      } catch (err) {
        if (__DEV__) console.warn(`Failed to schedule Sugar reminder for ${id}:`, err);
      }
    } else {
      try {
        await this.notifier.cancelSugarReminder(id);
      } catch (err) {
        if (__DEV__) console.warn(`Failed to cancel Sugar reminder for ${id}:`, err);
      }
    }
  }

  async addSugarReminder(label: string, reminderTime: string): Promise<SugarReminderConfig> {
    const id = generateUniqueId('sugar_custom');
    await this.saveSugarReminder(id, reminderTime, true, label);
    return {
      id,
      label,
      reminderTime,
      enabled: true,
    };
  }

  async deleteSugarReminder(id: string): Promise<void> {
    await this.remindersRepo.deleteByEntity('sugar_reminder', id);
    try {
      await this.notifier.cancelSugarReminder(id);
    } catch (e) {
      if (__DEV__) console.warn(`Failed to cancel Sugar reminder for ${id} on delete:`, e);
    }
  }

  async syncAllSugarReminders(): Promise<void> {
    const configs = await this.getSugarReminders();
    const activeIds = new Set<string>();

    for (const cfg of configs) {
      if (cfg.enabled) {
        activeIds.add(`sugar_check_${cfg.id}`);
        try {
          await this.notifier.scheduleSugarReminder({
            id: cfg.id,
            label: cfg.label,
            reminderTime: cfg.reminderTime,
          });
        } catch (err) {
          if (__DEV__) console.warn(`Failed to sync sugar reminder for ${cfg.id}:`, err);
        }
      } else {
        try {
          await this.notifier.cancelSugarReminder(cfg.id);
        } catch {
          // ignore
        }
      }
    }

    if (this.notifier.getScheduledTriggerIds) {
      try {
        const triggerIds = await this.notifier.getScheduledTriggerIds();
        for (const id of triggerIds) {
          if (id.startsWith('sugar_check_') && !activeIds.has(id)) {
            await this.notifier.cancelSugarReminder(id.replace(/^sugar_check_/, ''));
          }
        }
      } catch {
        // ignore
      }
    }
  }
}

export const bloodSugarService = new BloodSugarService();
