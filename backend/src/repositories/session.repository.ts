import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { UserSessionRow } from '../models/user.model.js';

export class SessionRepository {
  async create(userId: string, expiresAt: number, db: DbClient = getDb()): Promise<string> {
    // Opportunistic cleanup of expired rows for this user.
    await db.execute('DELETE FROM user_sessions WHERE user_id = ? AND expires_at <= ?', [
      userId,
      Date.now(),
    ]);

    const id = randomUUID();
    await db.execute('INSERT INTO user_sessions (id, user_id, expires_at) VALUES (?, ?, ?)', [
      id,
      userId,
      expiresAt,
    ]);
    return id;
  }

  async findActiveById(id: string, db: DbClient = getDb()): Promise<UserSessionRow | null> {
    return db.queryOne<UserSessionRow>(
      'SELECT * FROM user_sessions WHERE id = ? AND revoked_at IS NULL AND expires_at > ? LIMIT 1',
      [id, Date.now()]
    );
  }

  async revoke(id: string, db: DbClient = getDb()): Promise<number> {
    const result = await db.execute(
      'UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND revoked_at IS NULL',
      [id]
    );
    return result.affectedRows;
  }

  async revokeAllForUser(
    userId: string,
    exceptSessionId: string | null = null,
    db: DbClient = getDb()
  ): Promise<number> {
    const result = exceptSessionId
      ? await db.execute(
          'UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND id != ? AND revoked_at IS NULL',
          [userId, exceptSessionId]
        )
      : await db.execute(
          'UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL',
          [userId]
        );
    return result.affectedRows;
  }
}
