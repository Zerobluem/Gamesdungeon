import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { LinkedAccountRow, PlatformRow } from '../models/platform.model.js';

export class PlatformRepository {
  async findAll(db: DbClient = getDb()): Promise<PlatformRow[]> {
    return db.query<PlatformRow>('SELECT * FROM platforms ORDER BY id ASC');
  }

  async findBySlug(slug: string, db: DbClient = getDb()): Promise<PlatformRow | null> {
    return db.queryOne<PlatformRow>('SELECT * FROM platforms WHERE slug = ? LIMIT 1', [slug]);
  }

  async findLinkedAccountsByUser(userId: string, db: DbClient = getDb()): Promise<LinkedAccountRow[]> {
    return db.query<LinkedAccountRow>('SELECT * FROM linked_accounts WHERE user_id = ?', [userId]);
  }

  async findLinkedAccount(
    userId: string,
    platformId: number,
    db: DbClient = getDb()
  ): Promise<LinkedAccountRow | null> {
    return db.queryOne<LinkedAccountRow>(
      'SELECT * FROM linked_accounts WHERE user_id = ? AND platform_id = ? LIMIT 1',
      [userId, platformId]
    );
  }

  async findByExternalAccount(
    platformId: number,
    externalId: string,
    db: DbClient = getDb()
  ): Promise<LinkedAccountRow | null> {
    return db.queryOne<LinkedAccountRow>(
      'SELECT * FROM linked_accounts WHERE platform_id = ? AND external_id = ? LIMIT 1',
      [platformId, externalId]
    );
  }

  async upsertLinkedAccount(
    data: {
      userId: string;
      platformId: number;
      externalId?: string | null;
      externalUsername?: string | null;
      externalAvatar?: string | null;
      profileUrl?: string | null;
      connectionStatus: LinkedAccountRow['connection_status'];
      connectedAt?: string | null;
      lastSyncedAt?: string | null;
    },
    db: DbClient = getDb()
  ): Promise<LinkedAccountRow> {
    const existing = await this.findLinkedAccount(data.userId, data.platformId, db);
    if (existing) {
      await db.execute(
        `UPDATE linked_accounts
         SET external_id = ?, external_username = ?, external_avatar = ?, profile_url = ?,
             connection_status = ?, connected_at = COALESCE(?, connected_at),
             last_synced_at = COALESCE(?, last_synced_at), updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          data.externalId !== undefined ? data.externalId : existing.external_id,
          data.externalUsername !== undefined ? data.externalUsername : existing.external_username,
          data.externalAvatar !== undefined ? data.externalAvatar : existing.external_avatar,
          data.profileUrl !== undefined ? data.profileUrl : existing.profile_url,
          data.connectionStatus,
          data.connectedAt ?? null,
          data.lastSyncedAt ?? null,
          existing.id,
        ]
      );
      return (await this.findLinkedAccount(data.userId, data.platformId, db))!;
    }

    const id = randomUUID();
    await db.execute(
      `INSERT INTO linked_accounts
       (id, user_id, platform_id, external_id, external_username, external_avatar, profile_url, connection_status, connected_at, last_synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.userId,
        data.platformId,
        data.externalId ?? null,
        data.externalUsername ?? null,
        data.externalAvatar ?? null,
        data.profileUrl ?? null,
        data.connectionStatus,
        data.connectedAt ?? null,
        data.lastSyncedAt ?? null,
      ]
    );
    return (await this.findLinkedAccount(data.userId, data.platformId, db))!;
  }

  async disconnectAccount(userId: string, platformId: number, db: DbClient = getDb()): Promise<void> {
    await db.execute(
      `UPDATE linked_accounts
       SET connection_status = 'disconnected', external_id = NULL, external_username = NULL,
           external_avatar = NULL, profile_url = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND platform_id = ?`,
      [userId, platformId]
    );
  }
}
