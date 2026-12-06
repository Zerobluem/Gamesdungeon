import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { SyncHistoryRow } from '../models/platform.model.js';

export class SyncHistoryRepository {
  async createLog(
    data: {
      userId: string;
      platformId: number;
      status: SyncHistoryRow['status'];
      gamesImported?: number;
      gamesUpdated?: number;
      errorMessage?: string | null;
      completed?: boolean;
    },
    db: DbClient = getDb()
  ): Promise<string> {
    const id = randomUUID();
    await db.execute(
      `INSERT INTO sync_history (id, user_id, platform_id, status, games_imported, games_updated, error_message, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.userId,
        data.platformId,
        data.status,
        data.gamesImported ?? 0,
        data.gamesUpdated ?? 0,
        data.errorMessage ?? null,
        data.completed ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
      ]
    );
    return id;
  }

  async completeLog(
    id: string,
    data: {
      status: SyncHistoryRow['status'];
      gamesImported: number;
      gamesUpdated: number;
      errorMessage?: string | null;
    },
    db: DbClient = getDb()
  ): Promise<void> {
    await db.execute(
      `UPDATE sync_history
       SET status = ?, games_imported = ?, games_updated = ?, error_message = ?, completed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [data.status, data.gamesImported, data.gamesUpdated, data.errorMessage ?? null, id]
    );
  }

  async listByUser(
    userId: string,
    limit = 15,
    db: DbClient = getDb()
  ): Promise<Array<SyncHistoryRow & { platform_name: string; platform_slug: string }>> {
    return db.query(
      `SELECT sh.*, p.name AS platform_name, p.slug AS platform_slug
       FROM sync_history sh
       INNER JOIN platforms p ON p.id = sh.platform_id
       WHERE sh.user_id = ?
       ORDER BY sh.started_at DESC
       LIMIT ?`,
      [userId, limit]
    );
  }
}
