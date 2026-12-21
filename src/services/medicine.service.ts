import { getDatabase } from '@/database/database';
import {
  IMedicineLogRepository,
  IMedicineRepository,
  IMedicineScheduleRepository,
  MedicineLogRepository,
  MedicineRepository,
  MedicineScheduleRepository,
} from '@/repositories';
import { INotificationProvider, notificationProvider } from '@/notifications';
import {
  Medicine,
  MedicineDoseStatus,
  MedicineSchedule,
  MedicineWithSchedules,
  TimeSlot,
  TodayMedicineDose,
} from '@/types';
import { formatDateToYMD, generateUniqueId, parseTo24Hour } from '@/utils/date.utils';

export class MedicineService {
  private customNotifier?: INotificationProvider;

  constructor(
    private readonly medicineRepo: IMedicineRepository = new MedicineRepository(),
    private readonly scheduleRepo: IMedicineScheduleRepository = new MedicineScheduleRepository(),
    private readonly logRepo: IMedicineLogRepository = new MedicineLogRepository(),
    notifier?: INotificationProvider
  ) {
    this.customNotifier = notifier;
  }

  private get notifier(): INotificationProvider {
    return this.customNotifier ?? notificationProvider;
  }

  async getAllMedicines(): Promise<MedicineWithSchedules[]> {
    return this.medicineRepo.getAllWithSchedules(true);
  }

  async getTodayDoses(datePrefix?: string): Promise<TodayMedicineDose[]> {
    const prefix = datePrefix ?? formatDateToYMD();
    return this.logRepo.getTodayDoses(prefix);
  }

  async addMedicine(params: {
    name: string;
    dosage: string;
    instructions?: string;
    notes?: string;
    schedules: Array<{
      timeSlot: TimeSlot;
      reminderTime: string;
      daysOfWeek?: string;
    }>;
  }): Promise<MedicineWithSchedules> {
    const db = getDatabase();
    const medicineId = generateUniqueId('med');
    const createdSchedules: MedicineSchedule[] = [];
    let medicine!: Medicine;

    await db.withTransactionAsync(async () => {
      medicine = await this.medicineRepo.create({
        id: medicineId,
        name: params.name.trim(),
        dosage: params.dosage.trim(),
        instructions: params.instructions?.trim() || undefined,
        notes: params.notes?.trim() || undefined,
        isActive: true,
      });

      for (const s of params.schedules) {
        const scheduleId = generateUniqueId('sch');
        const schedule = await this.scheduleRepo.create({
          id: scheduleId,
          medicineId,
          timeSlot: s.timeSlot,
          reminderTime: parseTo24Hour(s.reminderTime),
          daysOfWeek: s.daysOfWeek ?? 'ALL',
          isActive: true,
        });
        createdSchedules.push(schedule);
      }
    });

    for (const schedule of createdSchedules) {
      try {
        await this.notifier?.scheduleMedicineReminder({
          medicineId,
          scheduleId: schedule.id,
          medicineName: medicine.name,
          dosage: medicine.dosage,
          instructions: medicine.instructions,
          timeSlot: schedule.timeSlot,
          reminderTime: schedule.reminderTime,
          daysOfWeek: schedule.daysOfWeek,
        });
      } catch (err) {
        if (__DEV__) {
          console.warn('Failed to schedule reminder notification for schedule:', schedule.id, err);
        }
      }
    }

    return {
      ...medicine,
      schedules: createdSchedules,
    };
  }

  async addScheduleToMedicine(params: {
    medicineId: string;
    timeSlot: TimeSlot;
    reminderTime: string;
    daysOfWeek?: string;
  }) {
    const medicine = await this.medicineRepo.getById(params.medicineId);
    if (!medicine) {
      throw new Error(`Medicine not found: ${params.medicineId}`);
    }

    const scheduleId = generateUniqueId('sch');
    const schedule = await this.scheduleRepo.create({
      id: scheduleId,
      medicineId: params.medicineId,
      timeSlot: params.timeSlot,
      reminderTime: parseTo24Hour(params.reminderTime),
      daysOfWeek: params.daysOfWeek ?? 'ALL',
      isActive: true,
    });

    try {
      await this.notifier?.scheduleMedicineReminder({
        medicineId: medicine.id,
        scheduleId: schedule.id,
        medicineName: medicine.name,
        dosage: medicine.dosage,
        instructions: medicine.instructions,
        timeSlot: schedule.timeSlot,
        reminderTime: schedule.reminderTime,
        daysOfWeek: schedule.daysOfWeek,
      });
    } catch (err) {
      if (__DEV__) {
        console.warn('Failed to schedule reminder notification for schedule:', schedule.id, err);
      }
    }

    return schedule;
  }

  async updateMedicine(
    medicine: Medicine,
    newSchedules?: Array<{
      timeSlot: TimeSlot;
      reminderTime: string;
      daysOfWeek?: string;
    }>
  ): Promise<Medicine> {
    const db = getDatabase();
    let updated!: Medicine;
    let activeSchedules: MedicineSchedule[] = [];

    await db.withTransactionAsync(async () => {
      updated = await this.medicineRepo.update(medicine);

      if (newSchedules && newSchedules.length > 0) {
        // Reuse existing schedule IDs by matching timeSlot where possible so today's logs stay linked
        const existingSchedules = await this.scheduleRepo.getByMedicineId(medicine.id);
        const remainingExisting = [...existingSchedules];
        const nextActive: MedicineSchedule[] = [];

        for (const s of newSchedules) {
          const canonicalTime = parseTo24Hour(s.reminderTime);
          const daysOfWeek = s.daysOfWeek ?? 'ALL';

          const matchIdx = remainingExisting.findIndex(
            (ex) => ex.timeSlot === s.timeSlot && ex.reminderTime === canonicalTime
          );
          const slotMatchIdx =
            matchIdx >= 0
              ? matchIdx
              : remainingExisting.findIndex((ex) => ex.timeSlot === s.timeSlot);

          if (slotMatchIdx >= 0) {
            const reused = remainingExisting.splice(slotMatchIdx, 1)[0];
            await this.scheduleRepo.update({
              id: reused.id,
              timeSlot: s.timeSlot,
              reminderTime: canonicalTime,
              daysOfWeek,
              isActive: true,
            });
            nextActive.push({
              ...reused,
              timeSlot: s.timeSlot,
              reminderTime: canonicalTime,
              daysOfWeek,
              isActive: true,
            });
          } else {
            const created = await this.scheduleRepo.create({
              id: generateUniqueId('sch'),
              medicineId: medicine.id,
              timeSlot: s.timeSlot,
              reminderTime: canonicalTime,
              daysOfWeek,
              isActive: true,
            });
            nextActive.push(created);
          }
        }

        // Soft-deactivate removed schedules instead of hard-deleting so historical logs keep schedule_id
        for (const removed of remainingExisting) {
          await this.scheduleRepo.deactivate(removed.id);
        }

        activeSchedules = nextActive;
      } else {
        activeSchedules = await this.scheduleRepo.getByMedicineId(medicine.id);
      }
    });

    // Always cancel outdated notifications and reschedule if medicine is active
    try {
      await this.notifier?.cancelAllMedicineReminders(medicine.id);
    } catch (err) {
      if (__DEV__) {
        console.warn('Failed to cancel notifications for updated medicine:', medicine.id, err);
      }
    }

    if (updated.isActive) {
      for (const schedule of activeSchedules) {
        if (!schedule.isActive) continue;
        try {
          await this.notifier?.scheduleMedicineReminder({
            medicineId: updated.id,
            scheduleId: schedule.id,
            medicineName: updated.name,
            dosage: updated.dosage,
            instructions: updated.instructions,
            timeSlot: schedule.timeSlot,
            reminderTime: schedule.reminderTime,
            daysOfWeek: schedule.daysOfWeek,
          });
        } catch (err) {
          if (__DEV__) {
            console.warn('Failed to reschedule reminder notification for schedule:', schedule.id, err);
          }
        }
      }
    }

    return updated;
  }

  async deleteMedicine(medicineId: string): Promise<void> {
    const db = getDatabase();
    await db.withTransactionAsync(async () => {
      await this.scheduleRepo.deleteByMedicineId(medicineId);
      await this.medicineRepo.delete(medicineId);
    });

    try {
      await this.notifier?.cancelAllMedicineReminders(medicineId);
    } catch (err) {
      if (__DEV__) {
        console.warn('Failed to cancel notifications for deleted medicine:', medicineId, err);
      }
    }
  }

  async markDose(params: {
    medicineId: string;
    scheduleId?: string;
    scheduledTime: string;
    status: MedicineDoseStatus;
    notes?: string;
  }): Promise<void> {
    const logId = generateUniqueId('log');
    await this.logRepo.logDose({
      id: logId,
      medicineId: params.medicineId,
      scheduleId: params.scheduleId,
      scheduledTime: params.scheduledTime,
      status: params.status,
      notes: params.notes,
    });
  }

  async markMultipleDosesTaken(doses: TodayMedicineDose[], datePrefix?: string): Promise<void> {
    const prefix = datePrefix ?? formatDateToYMD();
    for (const dose of doses) {
      const scheduledTime = `${prefix} ${parseTo24Hour(dose.reminderTime)}`;
      await this.logRepo.logDose({
        id: generateUniqueId('log'),
        medicineId: dose.medicineId,
        scheduleId: dose.scheduleId,
        scheduledTime,
        status: 'taken',
      });
    }
  }

  async markMultipleDosesSkipped(doses: TodayMedicineDose[], datePrefix?: string): Promise<void> {
    const prefix = datePrefix ?? formatDateToYMD();
    for (const dose of doses) {
      const scheduledTime = `${prefix} ${parseTo24Hour(dose.reminderTime)}`;
      await this.logRepo.logDose({
        id: generateUniqueId('log'),
        medicineId: dose.medicineId,
        scheduleId: dose.scheduleId,
        scheduledTime,
        status: 'skipped',
      });
    }
  }

  async unmarkMultipleDoses(doses: TodayMedicineDose[]): Promise<void> {
    for (const dose of doses) {
      if (dose.logId) {
        await this.logRepo.deleteLog(dose.logId);
      }
    }
  }

  async unmarkDose(logId: string): Promise<void> {
    await this.logRepo.deleteLog(logId);
  }

  async getWeekRoutineStatus(startDateYMD: string, endDateYMD: string) {
    return this.logRepo.getWeekDosesStatus(startDateYMD, endDateYMD);
  }

  async syncAllMedicineReminders(): Promise<void> {
    const medicines = await this.getAllMedicines();
    const expectedPrefixes = new Set<string>();

    for (const med of medicines) {
      if (med.isActive && med.schedules) {
        for (const schedule of med.schedules) {
          if (schedule.isActive) {
            expectedPrefixes.add(`med_${med.id}_${schedule.id}`);
            try {
              await this.notifier?.scheduleMedicineReminder({
                medicineId: med.id,
                scheduleId: schedule.id,
                medicineName: med.name,
                dosage: med.dosage,
                instructions: med.instructions,
                timeSlot: schedule.timeSlot,
                reminderTime: schedule.reminderTime,
                daysOfWeek: schedule.daysOfWeek,
              });
            } catch (err) {
              if (__DEV__) {
                console.warn('Failed to sync reminder for schedule:', schedule.id, err);
              }
            }
          }
        }
      }
    }

    // Cancel any orphaned medicine triggers not matching an active schedule
    if (this.notifier?.getScheduledTriggerIds) {
      try {
        const triggerIds = await this.notifier.getScheduledTriggerIds();
        for (const triggerId of triggerIds) {
          if (!triggerId.startsWith('med_')) continue;
          const matchesActive = Array.from(expectedPrefixes).some(
            (prefix) => triggerId === prefix || triggerId.startsWith(`${prefix}_`)
          );
          if (!matchesActive) {
            await this.notifier.cancelMedicineReminder(triggerId);
          }
        }
      } catch (err) {
        if (__DEV__) {
          console.warn('Failed to clean up orphaned medicine reminders:', err);
        }
      }
    }
  }

  async getRecentLogs(limit = 50) {
    return this.logRepo.getRecentLogs(limit);
  }
}

export const medicineService = new MedicineService();
