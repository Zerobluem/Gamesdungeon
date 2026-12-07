import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';

export interface AchievementJoinedRow {
  achievement_id: string;
  external_achievement_id: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  global_percentage: number | null;
  unlocked: number | boolean;
  unlocked_at: string | null;
}

export interface UserAchievementJoinedRow extends AchievementJoinedRow {
  game_id: string;
  game_title: string;
  cover_image: string | null;
}

export class AchievementRepository {
  async getForUserAndGame(
    userId: string,
    gameId: string,
    db: DbClient = getDb()
  ): Promise<AchievementJoinedRow[]> {    return db.query<AchievementJoinedRow>(
      `SELECT
         ga.id AS achievement_id,
         ga.external_achievement_id,
         ga.name,
         ga.description,
         ga.icon_url,
         ga.global_percentage,
         COALESCE(ua.unlocked, 0) AS unlocked,
         ua.unlocked_at
       FROM game_achievements ga
       LEFT JOIN user_achievements ua ON ua.achievement_id = ga.id AND ua.user_id = ?
       WHERE ga.game_id = ?
       ORDER BY unlocked DESC, ga.name ASC`,
      [userId, gameId]
    );
  }

  async listForUser(
    userId: string,
    db: DbClient = getDb()
  ): Promise<UserAchievementJoinedRow[]> {
    return db.query<UserAchievementJoinedRow>(
      `SELECT
         ga.id AS achievement_id,
         ga.game_id,
         g.title AS game_title,
         g.cover_image,
         ga.external_achievement_id,
         ga.name,
         ga.description,
         ga.icon_url,
         ga.global_percentage,
         COALESCE(ua.unlocked, 0) AS unlocked,
         ua.unlocked_at
       FROM user_achievements ua
       INNER JOIN game_achievements ga ON ga.id = ua.achievement_id
       INNER JOIN games g ON g.id = ga.game_id
       WHERE ua.user_id = ?
       ORDER BY g.title ASC, ua.unlocked DESC, ga.name ASC`,
      [userId]
    );
  }

  async upsertGameAchievement(
    data: {
      gameId: string;
      externalAchievementId: string;
      name: string;
      description?: string | null;
      iconUrl?: string | null;
      globalPercentage?: number | null;
    },
    db: DbClient = getDb()
  ): Promise<string> {
    const existing = await db.queryOne<{ id: string }>(
      'SELECT id FROM game_achievements WHERE game_id = ? AND external_achievement_id = ? LIMIT 1',
      [data.gameId, data.externalAchievementId]
    );
    if (existing) {
      await db.execute(
        `UPDATE game_achievements SET name = ?, description = COALESCE(?, description),
         icon_url = COALESCE(?, icon_url), global_percentage = COALESCE(?, global_percentage)
         WHERE id = ?`,
        [
          data.name,
          data.description ?? null,
          data.iconUrl ?? null,
          data.globalPercentage ?? null,
          existing.id,
        ]
      );
      return existing.id;
    }

    const id = randomUUID();
    await db.execute(
      `INSERT INTO game_achievements (id, game_id, external_achievement_id, name, description, icon_url, global_percentage)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.gameId,
        data.externalAchievementId,
        data.name,
        data.description ?? null,
        data.iconUrl ?? null,
        data.globalPercentage ?? null,
      ]
    );
    return id;
  }

  async upsertUserAchievement(
    data: {
      userId: string;
      gameId: string;
      achievementId: string;
      unlocked: boolean;
      unlockedAt: string | null;
    },
    db: DbClient = getDb()
  ): Promise<void> {
    const existing = await db.queryOne<{ id: string }>(
      'SELECT id FROM user_achievements WHERE user_id = ? AND achievement_id = ? LIMIT 1',
      [data.userId, data.achievementId]
    );
    if (existing) {
      await db.execute(
        'UPDATE user_achievements SET unlocked = ?, unlocked_at = ? WHERE id = ?',
        [data.unlocked ? 1 : 0, data.unlockedAt, existing.id]
      );
      return;
    }
    await db.execute(
      'INSERT INTO user_achievements (id, user_id, game_id, achievement_id, unlocked, unlocked_at) VALUES (?, ?, ?, ?, ?, ?)',
      [randomUUID(), data.userId, data.gameId, data.achievementId, data.unlocked ? 1 : 0, data.unlockedAt]
    );
  }
}
