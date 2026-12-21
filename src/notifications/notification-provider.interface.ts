/**
 * Notification Provider Abstractions (ISP-compliant)
 * Decouples business logic from the concrete notification library.
 */

export interface MedicineReminderPayload {
  medicineId: string;
  scheduleId: string;
  medicineName: string;
  dosage: string;
  instructions?: string;
  timeSlot: string;
  reminderTime: string; // HH:mm format, e.g. "08:00"
  daysOfWeek?: string;  // e.g. "ALL" or "MON,WED,FRI"
}

export interface IMedicineReminderScheduler {
  scheduleMedicineReminder(reminder: MedicineReminderPayload): Promise<string>;
  cancelMedicineReminder(notificationId: string): Promise<void>;
  cancelAllMedicineReminders(medicineId: string): Promise<void>;
  rescheduleMedicineReminder(reminder: MedicineReminderPayload): Promise<string>;
}

export interface IMealReminderScheduler {
  scheduleMealReminder(meal: {
    id: string;
    mealType: string;
    label: string;
    targetTime: string;
  }): Promise<string>;
  cancelMealReminder(mealId: string): Promise<void>;
}

export interface IVitalsReminderScheduler {
  scheduleBPReminder(params: { id: string; label: string; reminderTime: string }): Promise<string>;
  cancelBPReminder(id: string): Promise<void>;
  scheduleSugarReminder(params: { id: string; label: string; reminderTime: string }): Promise<string>;
  cancelSugarReminder(id: string): Promise<void>;
}

export interface INotificationPermissions {
  requestPermissions(): Promise<boolean>;
  checkAlarmPermissions(): Promise<{ exactAlarmPermitted: boolean; notificationsPermitted: boolean }>;
  openAlarmSettings(): Promise<void>;
  openNotificationSettings(): Promise<void>;
}

export interface INotificationDiagnostics {
  displayAlarmNow(medicineName?: string, dosage?: string): Promise<string>;
  displayReminderNow?(medicineName?: string, dosage?: string): Promise<string>;
  triggerTestAlarm(medicineName?: string, delaySeconds?: number): Promise<string>;
  triggerTestReminder?(medicineName?: string, delaySeconds?: number): Promise<string>;
  getScheduledTriggerIds?(): Promise<string[]>;
}

export interface INotificationProvider
  extends IMedicineReminderScheduler,
    IMealReminderScheduler,
    IVitalsReminderScheduler,
    INotificationPermissions,
    INotificationDiagnostics {}
