import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { UserGameRow } from '../models/game.model.js';

export interface UserLibraryJoinedRow {
  user_game_id: string;
  user_id: string;
  game_id: string;
  platform_id: number;
  platform_name: string;
  platform_slug: 'steam' | 'epic';
  ownership_type: string;
  playtime_minutes: number | null;
  recent_playtime_minutes: number | null;
  installation_status: string;
  purchase_price: number | null;
  purchase_currency: string | null;
  acquired_at: string | null;
  imported_at: string;
  updated_at: string;
  title: string;
  normalized_title: string;
  edition_tag: string | null;
  description: string | null;
  cover_image: string | null;
  background_image: string | null;
  release_date: string | null;
  developer: string | null;
  publisher: string | null;
  genres: string | null;
  metacritic_score: number | null;
  metadata_source: string;
  external_game_id: string | null;
  store_url: string | null;
}

export interface LibraryQueryOptions {
  search?: string;
  platform?: 'steam' | 'epic' | 'all';
  genre?: string;
  ownershipType?: string;
  playedStatus?: 'all' | 'played' | 'unplayed';
  sortBy?: 'title' | 'playtime' | 'recent' | 'added';
  sortDir?: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export class LibraryRepository {
  async findOwnership(
    userId: string,
    gameId: string,
    platformId: number,
    db: DbClient = getDb()
  ): Promise<UserGameRow | null> {
    return db.queryOne<UserGameRow>(
      'SELECT * FROM user_games WHERE user_id = ? AND game_id = ? AND platform_id = ? LIMIT 1',
      [userId, gameId, platformId]
    );
  }

  async upsertOwnership(
    data: {
      userId: string;
      gameId: string;
      platformId: number;
      ownershipType: string;
      playtimeMinutes: number | null;
      recentPlaytimeMinutes?: number | null;
      installationStatus?: string;
      purchasePrice?: number | null;
      purchaseCurrency?: string | null;
      acquiredAt?: string | null;
    },
    db: DbClient = getDb()
  ): Promise<{ action: 'inserted' | 'updated'; record: UserGameRow }> {
    const existing = await this.findOwnership(data.userId, data.gameId, data.platformId, db);
    if (existing) {
      await db.execute(
        `UPDATE user_games
         SET ownership_type = ?,
             playtime_minutes = COALESCE(?, playtime_minutes),
             recent_playtime_minutes = COALESCE(?, recent_playtime_minutes),
             installation_status = COALESCE(?, installation_status),
             purchase_price = COALESCE(?, purchase_price),
             purchase_currency = COALESCE(?, purchase_currency),
             acquired_at = COALESCE(?, acquired_at),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          data.ownershipType || existing.ownership_type,
          data.playtimeMinutes !== undefined ? data.playtimeMinutes : null,
          data.recentPlaytimeMinutes !== undefined ? data.recentPlaytimeMinutes : null,
          data.installationStatus ?? null,
          data.purchasePrice !== undefined ? data.purchasePrice : null,
          data.purchaseCurrency !== undefined ? data.purchaseCurrency : null,
          data.acquiredAt ?? null,
          existing.id,
        ]
      );
      const updated = (await this.findOwnership(data.userId, data.gameId, data.platformId, db))!;
      return { action: 'updated', record: updated };
    }

    const id = randomUUID();
    await db.execute(
      `INSERT INTO user_games
       (id, user_id, game_id, platform_id, ownership_type, playtime_minutes, recent_playtime_minutes,
        installation_status, purchase_price, purchase_currency, acquired_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.userId,
        data.gameId,
        data.platformId,
        data.ownershipType,
        data.playtimeMinutes,
        data.recentPlaytimeMinutes ?? null,
        data.installationStatus ?? 'unknown',
        data.purchasePrice ?? null,
        data.purchaseCurrency ?? null,
        data.acquiredAt ?? null,
      ]
    );
    const inserted = (await this.findOwnership(data.userId, data.gameId, data.platformId, db))!;
    return { action: 'inserted', record: inserted };
  }

  async getAllUserLibraryRows(userId: string, db: DbClient = getDb()): Promise<UserLibraryJoinedRow[]> {
    return db.query<UserLibraryJoinedRow>(
      `SELECT
         ug.id AS user_game_id,
         ug.user_id,
         ug.game_id,
         ug.platform_id,
         p.name AS platform_name,
         p.slug AS platform_slug,
         ug.ownership_type,
         ug.playtime_minutes,
         ug.recent_playtime_minutes,
         ug.installation_status,
         ug.purchase_price,
         ug.purchase_currency,
         ug.acquired_at,
         ug.imported_at,
         ug.updated_at,
         g.title,
         g.normalized_title,
         g.edition_tag,
         g.description,
         g.cover_image,
         g.background_image,
         g.release_date,
         g.developer,
         g.publisher,
         g.genres,
         g.metacritic_score,
         g.metadata_source,
         gpi.external_game_id,
         gpi.store_url
       FROM user_games ug
       INNER JOIN games g ON g.id = ug.game_id
       INNER JOIN platforms p ON p.id = ug.platform_id
       LEFT JOIN game_platform_ids gpi ON gpi.game_id = ug.game_id AND gpi.platform_id = ug.platform_id
       WHERE ug.user_id = ?
       ORDER BY g.title ASC`,
      [userId]
    );
  }

  /**
   * Applies filtering, sorting and pagination in SQL and returns only the
   * page's game ids plus the total match count.
   */
  async queryUserLibraryGameIds(
    userId: string,
    options: LibraryQueryOptions,
    db: DbClient = getDb()
  ): Promise<{ gameIds: string[]; total: number }> {
    const conditions: string[] = [];
    const params: unknown[] = [userId];

    if (options.search?.trim()) {
      const term = options.search.trim().toLowerCase();
      const like = `%${term}%`;
      conditions.push(
        "(LOWER(g.title) LIKE ? OR LOWER(COALESCE(g.developer, '')) LIKE ? OR COALESCE(g.genres, '') LIKE ?)"
      );
      params.push(like, like, `%${options.search.trim()}%`);
    }

    if (options.platform && options.platform !== 'all') {
      conditions.push(
        `EXISTS (SELECT 1 FROM user_games ugp
                  INNER JOIN platforms pp ON pp.id = ugp.platform_id
                  WHERE ugp.game_id = g.id AND ugp.user_id = ? AND pp.slug = ?)`
      );
      params.push(userId, options.platform);
    }

    if (options.genre?.trim()) {
      conditions.push("COALESCE(g.genres, '') LIKE ?");
      params.push(`%"${options.genre.trim()}"%`);
    }

    if (options.ownershipType && options.ownershipType !== 'all') {
      conditions.push(
        `EXISTS (SELECT 1 FROM user_games ugo
                  WHERE ugo.game_id = g.id AND ugo.user_id = ? AND ugo.ownership_type = ?)`
      );
      params.push(userId, options.ownershipType);
    }

    if (options.playedStatus === 'played') {
      conditions.push(
        `EXISTS (SELECT 1 FROM user_games ugpl
                  WHERE ugpl.game_id = g.id AND ugpl.user_id = ? AND COALESCE(ugpl.playtime_minutes, 0) > 0)`
      );
      params.push(userId);
    } else if (options.playedStatus === 'unplayed') {
      conditions.push(
        `NOT EXISTS (SELECT 1 FROM user_games ugpl
                      WHERE ugpl.game_id = g.id AND ugpl.user_id = ? AND COALESCE(ugpl.playtime_minutes, 0) > 0)`
      );
      params.push(userId);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(DISTINCT g.id) AS total
       FROM games g
       INNER JOIN user_games ug ON ug.game_id = g.id AND ug.user_id = ?
       ${whereClause}`,
      params
    );

    const dir = options.sortDir === 'desc' ? 'DESC' : 'ASC';
    let orderBy: string;
    switch (options.sortBy) {
      case 'playtime':
        orderBy = `(CASE WHEN COUNT(ug.id) = SUM(CASE WHEN ug.playtime_minutes IS NULL THEN 1 ELSE 0 END)
                         THEN -1 ELSE SUM(COALESCE(ug.playtime_minutes, 0)) END) ${dir}`;
        break;
      case 'recent':
        orderBy = `SUM(COALESCE(ug.recent_playtime_minutes, 0)) ${dir}`;
        break;
      case 'added':
        orderBy = `MAX(ug.imported_at) ${dir}`;
        break;
      default:
        orderBy = `g.title ${dir}`;
    }

    const page = Math.max(options.page, 1);
    const pageSize = Math.min(Math.max(options.pageSize, 1), 100);
    const rows = await db.query<{ game_id: string }>(
      `SELECT g.id AS game_id
       FROM games g
       INNER JOIN user_games ug ON ug.game_id = g.id AND ug.user_id = ?
       ${whereClause}
       GROUP BY g.id
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize]
    );

    return { gameIds: rows.map((r) => r.game_id), total: Number(countRow?.total ?? 0) };
  }

  async getUserLibraryRowsForGames(
    userId: string,
    gameIds: string[],
    db: DbClient = getDb()
  ): Promise<UserLibraryJoinedRow[]> {
    if (gameIds.length === 0) return [];
    const placeholders = gameIds.map(() => '?').join(',');
    return db.query<UserLibraryJoinedRow>(
      `SELECT
         ug.id AS user_game_id,
         ug.user_id,
         ug.game_id,
         ug.platform_id,
         p.name AS platform_name,
         p.slug AS platform_slug,
         ug.ownership_type,
         ug.playtime_minutes,
         ug.recent_playtime_minutes,
         ug.installation_status,
         ug.purchase_price,
         ug.purchase_currency,
         ug.acquired_at,
         ug.imported_at,
         ug.updated_at,
         g.title,
         g.normalized_title,
         g.edition_tag,
         g.description,
         g.cover_image,
         g.background_image,
         g.release_date,
         g.developer,
         g.publisher,
         g.genres,
         g.metacritic_score,
         g.metadata_source,
         gpi.external_game_id,
         gpi.store_url
       FROM user_games ug
       INNER JOIN games g ON g.id = ug.game_id
       INNER JOIN platforms p ON p.id = ug.platform_id
       LEFT JOIN game_platform_ids gpi ON gpi.game_id = ug.game_id AND gpi.platform_id = ug.platform_id
       WHERE ug.user_id = ? AND ug.game_id IN (${placeholders})
       ORDER BY g.title ASC, p.id ASC`,
      [userId, ...gameIds]
    );
  }

  async getGenreJsonForUser(userId: string, db: DbClient = getDb()): Promise<string[]> {
    const rows = await db.query<{ genres: string | null }>(
      `SELECT g.genres
       FROM games g
       INNER JOIN user_games ug ON ug.game_id = g.id
       WHERE ug.user_id = ? AND g.genres IS NOT NULL`,
      [userId]
    );
    return rows.map((r) => r.genres).filter((genres): genres is string => Boolean(genres));
  }

  async countDistinctGamesForUser(userId: string, db: DbClient = getDb()): Promise<number> {
    const row = await db.queryOne<{ count: number }>(
      'SELECT COUNT(DISTINCT game_id) AS count FROM user_games WHERE user_id = ?',
      [userId]
    );
    return Number(row?.count ?? 0);
  }

  async getUserRowsForGame(
    userId: string,
    gameId: string,
    db: DbClient = getDb()
  ): Promise<UserLibraryJoinedRow[]> {
    return db.query<UserLibraryJoinedRow>(
      `SELECT
         ug.id AS user_game_id,
         ug.user_id,
         ug.game_id,
         ug.platform_id,
         p.name AS platform_name,
         p.slug AS platform_slug,
         ug.ownership_type,
         ug.playtime_minutes,
         ug.recent_playtime_minutes,
         ug.installation_status,
         ug.purchase_price,
         ug.purchase_currency,
         ug.acquired_at,
         ug.imported_at,
         ug.updated_at,
         g.title,
         g.normalized_title,
         g.edition_tag,
         g.description,
         g.cover_image,
         g.background_image,
         g.release_date,
         g.developer,
         g.publisher,
         g.genres,
         g.metacritic_score,
         g.metadata_source,
         gpi.external_game_id,
         gpi.store_url
       FROM user_games ug
       INNER JOIN games g ON g.id = ug.game_id
       INNER JOIN platforms p ON p.id = ug.platform_id
       LEFT JOIN game_platform_ids gpi ON gpi.game_id = ug.game_id AND gpi.platform_id = ug.platform_id
       WHERE ug.user_id = ? AND ug.game_id = ?`,
      [userId, gameId]
    );
  }

  async updateUserGame(
    userId: string,
    gameId: string,
    platformId: number | undefined,
    updates: {
      ownershipType?: string;
      playtimeMinutes?: number | null;
      installationStatus?: string;
      purchasePrice?: number | null;
      purchaseCurrency?: string | null;
    },
    db: DbClient = getDb()
  ): Promise<number> {
    const sets: string[] = [];
    const params: unknown[] = [];

    if (updates.ownershipType !== undefined) {
      sets.push('ownership_type = ?');
      params.push(updates.ownershipType);
    }
    if (updates.playtimeMinutes !== undefined) {
      sets.push('playtime_minutes = ?');
      params.push(updates.playtimeMinutes);
    }
    if (updates.installationStatus !== undefined) {
      sets.push('installation_status = ?');
      params.push(updates.installationStatus);
    }
    if (updates.purchasePrice !== undefined) {
      sets.push('purchase_price = ?');
      params.push(updates.purchasePrice);
    }
    if (updates.purchaseCurrency !== undefined) {
      sets.push('purchase_currency = ?');
      params.push(updates.purchaseCurrency);
    }

    if (sets.length === 0) return 0;
    sets.push('updated_at = CURRENT_TIMESTAMP');

    if (platformId !== undefined) {
      params.push(userId, gameId, platformId);
      const res = await db.execute(
        `UPDATE user_games SET ${sets.join(', ')} WHERE user_id = ? AND game_id = ? AND platform_id = ?`,
        params
      );
      return res.affectedRows;
    }

    params.push(userId, gameId);
    const res = await db.execute(
      `UPDATE user_games SET ${sets.join(', ')} WHERE user_id = ? AND game_id = ?`,
      params
    );
    return res.affectedRows;
  }

  async deleteUserGamePlatform(
    userId: string,
    gameId: string,
    platformId: number,
    db: DbClient = getDb()
  ): Promise<number> {
    const res = await db.execute(
      'DELETE FROM user_games WHERE user_id = ? AND game_id = ? AND platform_id = ?',
      [userId, gameId, platformId]
    );
    return res.affectedRows;
  }

  async getDismissedDuplicatePairs(
    userId: string,
    db: DbClient = getDb()
  ): Promise<Array<{ source_game_id: string; target_game_id: string }>> {
    return db.query(
      `SELECT source_game_id, target_game_id FROM duplicate_resolutions
       WHERE user_id = ? AND resolution = 'dismissed'`,
      [userId]
    );
  }

  async recordDuplicateResolution(
    userId: string,
    sourceGameId: string,
    targetGameId: string,
    resolution: 'merged' | 'dismissed',
    db: DbClient = getDb()
  ): Promise<void> {
    const existing = await db.queryOne<{ id: string }>(
      `SELECT id FROM duplicate_resolutions
       WHERE user_id = ? AND source_game_id = ? AND target_game_id = ? LIMIT 1`,
      [userId, sourceGameId, targetGameId]
    );
    if (existing) {
      await db.execute('UPDATE duplicate_resolutions SET resolution = ? WHERE id = ?', [
        resolution,
        existing.id,
      ]);
      return;
    }
    await db.execute(
      `INSERT INTO duplicate_resolutions (id, user_id, source_game_id, target_game_id, resolution)
       VALUES (?, ?, ?, ?, ?)`,
      [randomUUID(), userId, sourceGameId, targetGameId, resolution]
    );
  }

  async mergeUserGameReferences(
    userId: string,
    sourceGameId: string,
    targetGameId: string,
    db: DbClient = getDb()
  ): Promise<void> {
    const sourceEntries = await db.query<UserGameRow>(
      'SELECT * FROM user_games WHERE user_id = ? AND game_id = ?',
      [userId, sourceGameId]
    );
    for (const entry of sourceEntries) {
      const existingTarget = await this.findOwnership(userId, targetGameId, entry.platform_id, db);
      if (existingTarget) {
        const mergedPlaytime =
          Math.max(existingTarget.playtime_minutes ?? 0, entry.playtime_minutes ?? 0) ||
          existingTarget.playtime_minutes;
        await db.execute('UPDATE user_games SET playtime_minutes = ? WHERE id = ?', [
          mergedPlaytime,
          existingTarget.id,
        ]);
        await db.execute('DELETE FROM user_games WHERE id = ?', [entry.id]);
      } else {
        await db.execute('UPDATE user_games SET game_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
          targetGameId,
          entry.id,
        ]);
      }
    }

    await db.execute(
      'UPDATE game_platform_ids SET game_id = ? WHERE game_id = ? AND platform_id NOT IN (SELECT platform_id FROM (SELECT platform_id FROM game_platform_ids WHERE game_id = ?) AS tmp)',
      [targetGameId, sourceGameId, targetGameId]
    ).catch(() => {});

    // Re-point wishlist entries, dropping ones that would collide with the target.
    const wishRows = await db.query<{ id: string }>(
      'SELECT id FROM wishlist WHERE user_id = ? AND game_id = ?',
      [userId, sourceGameId]
    );
    for (const wish of wishRows) {
      const collision = await db.queryOne<{ id: string }>(
        'SELECT id FROM wishlist WHERE user_id = ? AND game_id = ? LIMIT 1',
        [userId, targetGameId]
      );
      if (collision) {
        await db.execute('DELETE FROM wishlist WHERE id = ?', [wish.id]);
      } else {
        await db.execute(
          'UPDATE wishlist SET game_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [targetGameId, wish.id]
        );
      }
    }

    // Re-point achievement definitions (and their unlocks) to the target game.
    const achievementDefs = await db.query<{ id: string; external_achievement_id: string }>(
      'SELECT id, external_achievement_id FROM game_achievements WHERE game_id = ?',
      [sourceGameId]
    );
    for (const def of achievementDefs) {
      const collision = await db.queryOne<{ id: string }>(
        'SELECT id FROM game_achievements WHERE game_id = ? AND external_achievement_id = ? LIMIT 1',
        [targetGameId, def.external_achievement_id]
      );
      if (collision) {
        // The target already defines this achievement: keep one unlock per user.
        const unlocks = await db.query<{ id: string; user_id: string }>(
          'SELECT id, user_id FROM user_achievements WHERE achievement_id = ?',
          [def.id]
        );
        for (const unlock of unlocks) {
          const existing = await db.queryOne<{ id: string }>(
            'SELECT id FROM user_achievements WHERE user_id = ? AND achievement_id = ? LIMIT 1',
            [unlock.user_id, collision.id]
          );
          if (existing) {
            await db.execute('DELETE FROM user_achievements WHERE id = ?', [unlock.id]);
          } else {
            await db.execute(
              'UPDATE user_achievements SET achievement_id = ?, game_id = ? WHERE id = ?',
              [collision.id, targetGameId, unlock.id]
            );
          }
        }
        await db.execute('DELETE FROM game_achievements WHERE id = ?', [def.id]);
      } else {
        await db.execute('UPDATE game_achievements SET game_id = ? WHERE id = ?', [
          targetGameId,
          def.id,
        ]);
        await db.execute('UPDATE user_achievements SET game_id = ? WHERE achievement_id = ?', [
          targetGameId,
          def.id,
        ]);
      }
    }

    await this.recordDuplicateResolution(userId, sourceGameId, targetGameId, 'merged', db);
  }
}
