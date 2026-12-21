import {
  IBloodPressureRepository,
  BloodPressureRepository,
  IReminderRepository,
  reminderRepository,
} from '@/repositories';
import { BloodPressureLog } from '@/types';
import { INotificationProvider, notificationProvider } from '@/notifications';
import { formatDateToYMD, generateUniqueId } from '@/utils/date.utils';

export interface BPReminderConfig {
  id: string;
  label: string;
  reminderTime: string; // 24-hr format like "08:00" or "19:00"
  enabled: boolean;
}

export interface BPAverageResult {
  avgSystolic: number | null;
  avgDiastolic: number | null;
  avgPulse: number | null;
  count: number;
}

const DEFAULT_BP_REMINDERS: BPReminderConfig[] = [
  { id: 'morning', label: 'Morning Blood Pressure Check', reminderTime: '08:00', enabled: true },
  { id: 'evening', label: 'Evening Blood Pressure Check', reminderTime: '19:00', enabled: true },
];

export class BloodPressureService {
  private customNotifier?: INotificationProvider;

  constructor(
    private readonly bpRepo: IBloodPressureRepository = new BloodPressureRepository(),
    notifier?: INotificationProvider,
    private readonly remindersRepo: IReminderRepository = reminderRepository
  ) {
    this.customNotifier = notifier;
  }

  private get notifier(): INotificationProvider {
    return this.customNotifier ?? notificationProvider;
  }

  async getAllLogs(): Promise<BloodPressureLog[]> {
    return this.bpRepo.getAll();
  }

  async getLatestLog(): Promise<BloodPressureLog | null> {
    const logs = await this.bpRepo.getAll();
    return logs[0] || null;
  }

  async addLog(params: {
    systolic: number;
    diastolic: number;
    pulse?: number;
    loggedAt?: string;
    notes?: string;
    arm?: 'left' | 'right';
  }): Promise<BloodPressureLog> {
    const id = generateUniqueId('bp');
    const loggedAt = params.loggedAt || new Date().toISOString();

    return this.bpRepo.create({
      id,
      systolic: Math.round(params.systolic),
      diastolic: Math.round(params.diastolic),
      pulse: params.pulse ? Math.round(params.pulse) : undefined,
      loggedAt,
      notes: params.notes?.trim() || undefined,
      arm: params.arm,
    });
  }

  async updateLog(log: BloodPressureLog): Promise<BloodPressureLog> {
    return this.bpRepo.update(log);
  }

  async deleteLog(id: string): Promise<void> {
    return this.bpRepo.delete(id);
  }

  // ----------------------------------------------------
  // Statistical Calculations (Weekly, Monthly, Today)
  // ----------------------------------------------------

  calculateWeeklyAverage(
    logs: BloodPressureLog[],
    referenceDate: Date = new Date()
  ): BPAverageResult {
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
      return { avgSystolic: null, avgDiastolic: null, avgPulse: null, count: 0 };
    }

    const totalSys = weekLogs.reduce((acc, curr) => acc + curr.systolic, 0);
    const totalDia = weekLogs.reduce((acc, curr) => acc + curr.diastolic, 0);
    const pulseLogs = weekLogs.filter((l) => l.pulse !== undefined && l.pulse > 0);
    const totalPulse = pulseLogs.reduce((acc, curr) => acc + (curr.pulse || 0), 0);

    return {
      avgSystolic: Math.round(totalSys / weekLogs.length),
      avgDiastolic: Math.round(totalDia / weekLogs.length),
      avgPulse: pulseLogs.length > 0 ? Math.round(totalPulse / pulseLogs.length) : null,
      count: weekLogs.length,
    };
  }

  calculateMonthlyAverage(
    logs: BloodPressureLog[],
    referenceDate: Date = new Date()
  ): BPAverageResult {
    const ref = new Date(referenceDate);
    const startOfMonth = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
    const endOfMonth = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);

    const monthLogs = logs.filter((log) => {
      const logDate = new Date(log.loggedAt);
      return logDate >= startOfMonth && logDate <= endOfMonth;
    });

    if (monthLogs.length === 0) {
      return { avgSystolic: null, avgDiastolic: null, avgPulse: null, count: 0 };
    }

    const totalSys = monthLogs.reduce((acc, curr) => acc + curr.systolic, 0);
    const totalDia = monthLogs.reduce((acc, curr) => acc + curr.diastolic, 0);
    const pulseLogs = monthLogs.filter((l) => l.pulse !== undefined && l.pulse > 0);
    const totalPulse = pulseLogs.reduce((acc, curr) => acc + (curr.pulse || 0), 0);

    return {
      avgSystolic: Math.round(totalSys / monthLogs.length),
      avgDiastolic: Math.round(totalDia / monthLogs.length),
      avgPulse: pulseLogs.length > 0 ? Math.round(totalPulse / pulseLogs.length) : null,
      count: monthLogs.length,
    };
  }

  calculateTodayAverage(
    logs: BloodPressureLog[],
    referenceDate: Date = new Date()
  ): BPAverageResult {
    const todayStr = formatDateToYMD(referenceDate);
    const todayLogs = logs.filter((log) => formatDateToYMD(new Date(log.loggedAt)) === todayStr);

    if (todayLogs.length === 0) {
      return { avgSystolic: null, avgDiastolic: null, avgPulse: null, count: 0 };
    }

    const totalSys = todayLogs.reduce((acc, curr) => acc + curr.systolic, 0);
    const totalDia = todayLogs.reduce((acc, curr) => acc + curr.diastolic, 0);
    const pulseLogs = todayLogs.filter((l) => l.pulse !== undefined && l.pulse > 0);
    const totalPulse = pulseLogs.reduce((acc, curr) => acc + (curr.pulse || 0), 0);

    return {
      avgSystolic: Math.round(totalSys / todayLogs.length),
      avgDiastolic: Math.round(totalDia / todayLogs.length),
      avgPulse: pulseLogs.length > 0 ? Math.round(totalPulse / pulseLogs.length) : null,
      count: todayLogs.length,
    };
  }

  // ----------------------------------------------------
  // BP Reminders & Alarms
  // ----------------------------------------------------

  private async upsertBPReminderRow(
    id: string,
    reminderTime: string,
    enabled: boolean,
    label?: string
  ): Promise<string> {
    const title =
      label ||
      (id === 'morning'
        ? 'Morning Blood Pressure Check'
        : id === 'evening'
        ? 'Evening Blood Pressure Check'
        : 'Blood Pressure Check');

    await this.remindersRepo.upsert({
      id: `bp_reminder_${id}`,
      entityType: 'bp_reminder',
      entityId: id,
      notificationId: `bp_check_${id}`,
      triggerTime: reminderTime,
      title,
      body: 'Time to check and record your blood pressure.',
      status: enabled ? 'active' : 'disabled',
    });

    return title;
  }

  async getBPReminders(): Promise<BPReminderConfig[]> {
    try {
      const rows = await this.remindersRepo.getByEntityType('bp_reminder');

      if (rows.length === 0) {
        for (const def of DEFAULT_BP_REMINDERS) {
          await this.upsertBPReminderRow(def.id, def.reminderTime, def.enabled, def.label);
        }
        return DEFAULT_BP_REMINDERS;
      }

      return rows.map((r) => ({
        id: r.entity_id,
        label: r.title,
        reminderTime: r.trigger_time,
        enabled: r.status === 'active',
      }));
    } catch (e) {
      if (__DEV__) console.warn('Error fetching BP reminders from db:', e);
      return DEFAULT_BP_REMINDERS;
    }
  }

  async saveBPReminder(
    id: string,
    reminderTime: string,
    enabled: boolean,
    label?: string
  ): Promise<void> {
    const title = await this.upsertBPReminderRow(id, reminderTime, enabled, label);

    if (enabled) {
      try {
        await this.notifier.scheduleBPReminder({
          id,
          label: title,
          reminderTime,
        });
      } catch (err) {
        if (__DEV__) console.warn(`Failed to schedule BP reminder for ${id}:`, err);
      }
    } else {
      try {
        await this.notifier.cancelBPReminder(id);
      } catch (err) {
        if (__DEV__) console.warn(`Failed to cancel BP reminder for ${id}:`, err);
      }
    }
  }

  async addBPReminder(label: string, reminderTime: string): Promise<BPReminderConfig> {
    const id = generateUniqueId('bp_custom');
    await this.saveBPReminder(id, reminderTime, true, label);
    return {
      id,
      label,
      reminderTime,
      enabled: true,
    };
  }

  async deleteBPReminder(id: string): Promise<void> {
    await this.remindersRepo.deleteByEntity('bp_reminder', id);
    try {
      await this.notifier.cancelBPReminder(id);
    } catch (e) {
      if (__DEV__) console.warn(`Failed to cancel BP reminder for ${id} on delete:`, e);
    }
  }

  async syncAllBPReminders(): Promise<void> {
    const configs = await this.getBPReminders();
    const activeIds = new Set<string>();

    for (const cfg of configs) {
      if (cfg.enabled) {
        activeIds.add(`bp_check_${cfg.id}`);
        try {
          await this.notifier.scheduleBPReminder({
            id: cfg.id,
            label: cfg.label,
            reminderTime: cfg.reminderTime,
          });
        } catch (e) {
          if (__DEV__) console.warn('Error syncing BP reminder:', e);
        }
      } else {
        try {
          await this.notifier.cancelBPReminder(cfg.id);
        } catch {
          // ignore
        }
      }
    }

    if (this.notifier.getScheduledTriggerIds) {
      try {
        const triggerIds = await this.notifier.getScheduledTriggerIds();
        for (const id of triggerIds) {
          if (id.startsWith('bp_check_') && !activeIds.has(id)) {
            await this.notifier.cancelBPReminder(id.replace(/^bp_check_/, ''));
          }
        }
      } catch {
        // ignore
      }
    }
  }
}

export const bloodPressureService = new BloodPressureService();
