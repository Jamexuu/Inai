import { getDatabase } from '@/database/database';

export interface StoredReminderRow {
  id: string;
  entity_type: string;
  entity_id: string;
  notification_id: string;
  trigger_time: string;
  title: string;
  body: string;
  status: string;
}

export interface IReminderRepository {
  getByEntityType(entityType: string): Promise<StoredReminderRow[]>;
  upsert(params: {
    id: string;
    entityType: string;
    entityId: string;
    notificationId: string;
    triggerTime: string;
    title: string;
    body: string;
    status: 'active' | 'disabled' | 'cancelled';
  }): Promise<void>;
  deleteByEntity(entityType: string, entityId: string): Promise<void>;
}

export class ReminderRepository implements IReminderRepository {
  async getByEntityType(entityType: string): Promise<StoredReminderRow[]> {
    const db = getDatabase();
    return db.getAllAsync<StoredReminderRow>(
      `SELECT id, entity_type, entity_id, notification_id, trigger_time, title, body, status
       FROM reminders
       WHERE entity_type = ?
       ORDER BY trigger_time ASC;`,
      [entityType]
    );
  }

  async upsert(params: {
    id: string;
    entityType: string;
    entityId: string;
    notificationId: string;
    triggerTime: string;
    title: string;
    body: string;
    status: 'active' | 'disabled' | 'cancelled';
  }): Promise<void> {
    const db = getDatabase();
    const now = new Date().toISOString();

    await db.runAsync(
      `INSERT INTO reminders (
        id, entity_type, entity_id, notification_id, trigger_time, title, body, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        trigger_time = excluded.trigger_time,
        title = excluded.title,
        body = excluded.body,
        status = excluded.status,
        updated_at = excluded.updated_at;`,
      [
        params.id,
        params.entityType,
        params.entityId,
        params.notificationId,
        params.triggerTime,
        params.title,
        params.body,
        params.status,
        now,
        now,
      ]
    );
  }

  async deleteByEntity(entityType: string, entityId: string): Promise<void> {
    const db = getDatabase();
    await db.runAsync('DELETE FROM reminders WHERE entity_type = ? AND entity_id = ?;', [
      entityType,
      entityId,
    ]);
  }
}

export const reminderRepository = new ReminderRepository();
