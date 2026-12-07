import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { UserPublic, UserRow } from '../models/user.model.js';

export function toPublicUser(row: UserRow): UserPublic {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    avatarUrl: row.avatar_url,
    preferredCurrency: row.preferred_currency,
    profileVisibility: row.profile_visibility,
    createdAt: row.created_at,
  };
}

export class UserRepository {
  async findByEmail(email: string, db: DbClient = getDb()): Promise<UserRow | null> {
    return db.queryOne<UserRow>('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1', [email]);
  }

  async findByUsername(username: string, db: DbClient = getDb()): Promise<UserRow | null> {
    return db.queryOne<UserRow>('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', [username]);
  }

  async findById(id: string, db: DbClient = getDb()): Promise<UserRow | null> {
    return db.queryOne<UserRow>('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
  }

  async create(
    data: { username: string; email: string; passwordHash: string },
    db: DbClient = getDb()
  ): Promise<UserRow> {
    const id = randomUUID();
    await db.execute(
      'INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)',
      [id, data.username, data.email.toLowerCase(), data.passwordHash]
    );
    const created = await this.findById(id, db);
    if (!created) throw new Error('Failed to retrieve newly created user.');
    return created;
  }

  async updateProfile(
    userId: string,
    updates: {
      username?: string;
      avatarUrl?: string | null;
      preferredCurrency?: string;
      profileVisibility?: 'private' | 'public';
    },
    db: DbClient = getDb()
  ): Promise<UserRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [];

    if (updates.username !== undefined) {
      sets.push('username = ?');
      params.push(updates.username);
    }
    if (updates.avatarUrl !== undefined) {
      sets.push('avatar_url = ?');
      params.push(updates.avatarUrl || null);
    }
    if (updates.preferredCurrency !== undefined) {
      sets.push('preferred_currency = ?');
      params.push(updates.preferredCurrency);
    }
    if (updates.profileVisibility !== undefined) {
      sets.push('profile_visibility = ?');
      params.push(updates.profileVisibility);
    }

    if (sets.length === 0) {
      return this.findById(userId, db);
    }

    sets.push('updated_at = CURRENT_TIMESTAMP');
    params.push(userId);
    await db.execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, params);
    return this.findById(userId, db);
  }

  async deleteById(userId: string, db: DbClient = getDb()): Promise<number> {
    const result = await db.execute('DELETE FROM users WHERE id = ?', [userId]);
    return result.affectedRows;
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
    db: DbClient = getDb()
  ): Promise<number> {
    const result = await db.execute(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [passwordHash, userId]
    );
    return result.affectedRows;
  }
}
