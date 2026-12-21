import { getDatabase } from '@/database/database';
import { DayDoseCount, MedicineDoseStatus, MedicineLog, TimeSlot, TodayMedicineDose } from '@/types';
import { getDayCodeFromDate, isScheduledOnDay } from '@/utils/date.utils';

export type { DayDoseCount };

const VALID_TIME_SLOTS: ReadonlySet<string> = new Set(['morning', 'afternoon', 'evening', 'bedtime']);
const VALID_DOSE_STATUSES: ReadonlySet<string> = new Set(['pending', 'taken', 'skipped', 'missed']);

function parseTimeSlot(value: string): TimeSlot {
  return VALID_TIME_SLOTS.has(value) ? (value as TimeSlot) : 'morning';
}

function parseDoseStatus(value: string | null): MedicineDoseStatus {
  return value && VALID_DOSE_STATUSES.has(value) ? (value as MedicineDoseStatus) : 'pending';
}

export interface IMedicineLogRepository {
  logDose(entry: {
    id: string;
    medicineId: string;
    scheduleId?: string;
    scheduledTime: string;
    status: MedicineDoseStatus;
    notes?: string;
  }): Promise<MedicineLog>;
  getTodayDoses(datePrefix: string): Promise<TodayMedicineDose[]>;
  getWeekDosesStatus(startDateYMD: string, endDateYMD: string): Promise<Record<string, DayDoseCount>>;
  getRecentLogs(limit?: number): Promise<MedicineLog[]>;
  deleteLog(id: string): Promise<void>;
}

export class MedicineLogRepository implements IMedicineLogRepository {
  async logDose(entry: {
    id: string;
    medicineId: string;
    scheduleId?: string;
    scheduledTime: string;
    status: MedicineDoseStatus;
    notes?: string;
  }): Promise<MedicineLog> {
    const db = getDatabase();
    const now = new Date().toISOString();
    const datePrefix = entry.scheduledTime.substring(0, 10);

    let savedId = entry.id;

    await db.withTransactionAsync(async () => {
      // Match first by schedule_id + day prefix, then fall back to medicine_id + exact scheduled_time
      let existing: { id: string } | null = null;
      if (entry.scheduleId) {
        existing = await db.getFirstAsync<{ id: string }>(
          `SELECT id FROM medicine_logs
           WHERE schedule_id = ? AND substr(scheduled_time, 1, 10) = ?
           ORDER BY logged_at DESC LIMIT 1;`,
          [entry.scheduleId, datePrefix]
        );
      }

      if (!existing) {
        existing = await db.getFirstAsync<{ id: string }>(
          `SELECT id FROM medicine_logs
           WHERE medicine_id = ? AND scheduled_time = ?
           ORDER BY logged_at DESC LIMIT 1;`,
          [entry.medicineId, entry.scheduledTime]
        );
      }

      if (existing) {
        savedId = existing.id;
        await db.runAsync(
          `UPDATE medicine_logs
           SET status = ?, logged_at = ?, notes = ?, schedule_id = COALESCE(?, schedule_id), scheduled_time = ?
           WHERE id = ?;`,
          [entry.status, now, entry.notes ?? null, entry.scheduleId ?? null, entry.scheduledTime, existing.id]
        );
      } else {
        await db.runAsync(
          `INSERT INTO medicine_logs (
            id, medicine_id, schedule_id, scheduled_time, logged_at, status, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            entry.id,
            entry.medicineId,
            entry.scheduleId ?? null,
            entry.scheduledTime,
            now,
            entry.status,
            entry.notes ?? null,
            now,
          ]
        );
      }
    });

    return {
      id: savedId,
      medicineId: entry.medicineId,
      scheduleId: entry.scheduleId,
      scheduledTime: entry.scheduledTime,
      loggedAt: now,
      status: entry.status,
      notes: entry.notes,
      createdAt: now,
    };
  }

  async getTodayDoses(datePrefix: string): Promise<TodayMedicineDose[]> {
    const db = getDatabase();

    // Fetch active medicines with their active schedules and the latest log for that day
    const rows = await db.getAllAsync<{
      schedule_id: string;
      medicine_id: string;
      medicine_name: string;
      dosage: string;
      instructions: string | null;
      time_slot: string;
      reminder_time: string;
      days_of_week: string;
      log_id: string | null;
      log_status: string | null;
      log_time: string | null;
    }>(
      `SELECT
        s.id AS schedule_id,
        m.id AS medicine_id,
        m.name AS medicine_name,
        m.dosage AS dosage,
        m.instructions AS instructions,
        s.time_slot AS time_slot,
        s.reminder_time AS reminder_time,
        s.days_of_week AS days_of_week,
        l.id AS log_id,
        l.status AS log_status,
        l.logged_at AS log_time
       FROM medicine_schedules s
       JOIN medicines m ON s.medicine_id = m.id
       LEFT JOIN medicine_logs l ON l.id = (
         SELECT l2.id FROM medicine_logs l2
         WHERE l2.schedule_id = s.id AND substr(l2.scheduled_time, 1, 10) = ?
         ORDER BY l2.logged_at DESC
         LIMIT 1
       )
       WHERE m.is_active = 1 AND s.is_active = 1
       ORDER BY s.reminder_time ASC;`,
      [datePrefix]
    );

    const targetDayCode = getDayCodeFromDate(datePrefix);
    const matchingRows = rows.filter((r) => r.log_id || isScheduledOnDay(r.days_of_week, targetDayCode));

    return matchingRows.map((r) => ({
      scheduleId: r.schedule_id,
      medicineId: r.medicine_id,
      medicineName: r.medicine_name,
      dosage: r.dosage,
      instructions: r.instructions ?? undefined,
      timeSlot: parseTimeSlot(r.time_slot),
      reminderTime: r.reminder_time,
      status: parseDoseStatus(r.log_status),
      loggedAt: r.log_time ?? undefined,
      logId: r.log_id ?? undefined,
    }));
  }

  async getWeekDosesStatus(startDateYMD: string, endDateYMD: string): Promise<Record<string, DayDoseCount>> {
    const db = getDatabase();

    // 1. Get active schedules to calculate scheduled count per day based on days_of_week
    const activeSchedules = await db.getAllAsync<{ days_of_week: string }>(
      `SELECT s.days_of_week
       FROM medicine_schedules s
       JOIN medicines m ON s.medicine_id = m.id
       WHERE m.is_active = 1 AND s.is_active = 1;`
    );

    // 2. Query logged statuses for active medicines grouped by canonical YYYY-MM-DD date prefix
    const rows = await db.getAllAsync<{
      date_prefix: string;
      taken_count: number;
      skipped_count: number;
    }>(
      `SELECT
        substr(l.scheduled_time, 1, 10) as date_prefix,
        SUM(CASE WHEN l.status = 'taken' THEN 1 ELSE 0 END) as taken_count,
        SUM(CASE WHEN l.status = 'skipped' THEN 1 ELSE 0 END) as skipped_count
       FROM medicine_logs l
       JOIN medicines m ON l.medicine_id = m.id
       WHERE m.is_active = 1
         AND substr(l.scheduled_time, 1, 10) >= ?
         AND substr(l.scheduled_time, 1, 10) <= ?
       GROUP BY substr(l.scheduled_time, 1, 10);`,
      [startDateYMD, endDateYMD]
    );

    const result: Record<string, DayDoseCount> = {};
    for (const r of rows) {
      const taken = Number(r.taken_count) || 0;
      const skipped = Number(r.skipped_count) || 0;
      const dayCode = getDayCodeFromDate(r.date_prefix);
      const dayScheduledCount = activeSchedules.filter((s) =>
        isScheduledOnDay(s.days_of_week, dayCode)
      ).length;
      const isAllTaken = dayScheduledCount > 0 && taken >= dayScheduledCount;
      result[r.date_prefix] = {
        dateYMD: r.date_prefix,
        totalScheduled: dayScheduledCount,
        takenCount: taken,
        skippedCount: skipped,
        isAllTaken,
        hasActivity: taken > 0 || skipped > 0,
      };
    }

    return result;
  }

  async getRecentLogs(limit = 50): Promise<MedicineLog[]> {
    const db = getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      medicine_id: string;
      schedule_id: string | null;
      scheduled_time: string;
      logged_at: string;
      status: string;
      notes: string | null;
      created_at: string;
    }>('SELECT * FROM medicine_logs ORDER BY logged_at DESC LIMIT ?;', [limit]);

    return rows.map((r) => ({
      id: r.id,
      medicineId: r.medicine_id,
      scheduleId: r.schedule_id ?? undefined,
      scheduledTime: r.scheduled_time,
      loggedAt: r.logged_at,
      status: parseDoseStatus(r.status),
      notes: r.notes ?? undefined,
      createdAt: r.created_at,
    }));
  }

  async deleteLog(id: string): Promise<void> {
    const db = getDatabase();
    await db.runAsync('DELETE FROM medicine_logs WHERE id = ?;', [id]);
  }
}
