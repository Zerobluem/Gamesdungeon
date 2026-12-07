import { DbClient, getDb } from '../config/database.js';
import { PriceQueueRow } from '../models/price.model.js';

export interface QueueProblemRow extends PriceQueueRow {
  title: string;
  cover_image: string | null;
}

function sqlTimestamp(msFromNow = 0): string {
  return new Date(Date.now() + msFromNow).toISOString().slice(0, 19).replace('T', ' ');
}

export class PriceQueueRepository {
  /**
   * Adds games to the background pricing queue. Existing pending/processing
   * entries are left alone; done/failed/review entries are retried.
   */
  async enqueueMany(
    gameIds: string[],
    options: { requeueCompleted?: boolean } = {},
    db: DbClient = getDb()
  ): Promise<number> {
    if (gameIds.length === 0) return 0;
    let enqueued = 0;

    await db.withTransaction(async (tx) => {
      const placeholders = gameIds.map(() => '?').join(',');
      const existingRows = await tx.query<{ game_id: string; status: string }>(
        `SELECT game_id, status FROM price_enrichment_queue WHERE game_id IN (${placeholders})`,
        gameIds
      );
      const existingStatus = new Map(existingRows.map((row) => [row.game_id, row.status]));

      for (const gameId of gameIds) {
        const status = existingStatus.get(gameId);
        if (status === undefined) {
          await tx.execute(
            `INSERT INTO price_enrichment_queue (game_id, status) VALUES (?, 'pending')`,
            [gameId]
          );
          enqueued++;
        } else if (
          options.requeueCompleted &&
          (status === 'done' || status === 'failed' || status === 'needs_review')
        ) {
          await tx.execute(
            `UPDATE price_enrichment_queue
             SET status = 'pending', attempts = 0, last_error = NULL, next_attempt_at = NULL,
                 updated_at = CURRENT_TIMESTAMP
             WHERE game_id = ?`,
            [gameId]
          );
          enqueued++;
        }
      }
    });

    return enqueued;
  }

  async claimBatch(limit: number, db: DbClient = getDb()): Promise<PriceQueueRow[]> {
    const now = sqlTimestamp();
    // 'failed' entries become eligible again after their backoff window, but
    // stop retrying automatically after 5 attempts until manually requeued.
    const rows = await db.query<PriceQueueRow>(
      `SELECT * FROM price_enrichment_queue
       WHERE (status = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?))
          OR (status = 'failed' AND attempts < 5 AND (next_attempt_at IS NULL OR next_attempt_at <= ?))
       ORDER BY created_at ASC
       LIMIT ?`,
      [now, now, limit]
    );

    for (const row of rows) {
      await db.execute(
        `UPDATE price_enrichment_queue
         SET status = 'processing', attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP
         WHERE game_id = ? AND status IN ('pending', 'failed')`,
        [row.game_id]
      );
    }
    return rows;
  }

  async markDone(gameId: string, db: DbClient = getDb()): Promise<void> {
    await db.execute(
      `UPDATE price_enrichment_queue
       SET status = 'done', last_error = NULL, next_attempt_at = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE game_id = ?`,
      [gameId]
    );
  }

  async markNeedsReview(gameId: string, message: string, db: DbClient = getDb()): Promise<void> {
    await db.execute(
      `UPDATE price_enrichment_queue
       SET status = 'needs_review', last_error = ?, next_attempt_at = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE game_id = ?`,
      [message, gameId]
    );
  }

  async markFailed(
    gameId: string,
    message: string,
    attempts: number,
    db: DbClient = getDb()
  ): Promise<void> {
    const backoffMs = Math.min(15 * 60 * 1000 * Math.pow(2, Math.max(attempts - 1, 0)), 24 * 60 * 60 * 1000);
    await db.execute(
      `UPDATE price_enrichment_queue
       SET status = 'failed', last_error = ?, next_attempt_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE game_id = ?`,
      [message, sqlTimestamp(backoffMs), gameId]
    );
  }

  async getStatsForUser(
    userId: string,
    db: DbClient = getDb()
  ): Promise<{ byStatus: Record<string, number>; queuedGames: number }> {
    const rows = await db.query<{ status: string; count: number }>(
      `SELECT q.status, COUNT(*) AS count
       FROM price_enrichment_queue q
       WHERE q.game_id IN (SELECT DISTINCT game_id FROM user_games WHERE user_id = ?)
       GROUP BY q.status`,
      [userId]
    );
    const byStatus: Record<string, number> = {};
    let queuedGames = 0;
    for (const row of rows) {
      byStatus[row.status] = Number(row.count);
      queuedGames += Number(row.count);
    }
    return { byStatus, queuedGames };
  }

  async getProblemsForUser(
    userId: string,
    limit = 50,
    db: DbClient = getDb()
  ): Promise<QueueProblemRow[]> {
    return db.query<QueueProblemRow>(
      `SELECT q.*, g.title, g.cover_image
       FROM price_enrichment_queue q
       INNER JOIN games g ON g.id = q.game_id
       WHERE q.game_id IN (SELECT DISTINCT game_id FROM user_games WHERE user_id = ?)
         AND q.status IN ('failed', 'needs_review')
       ORDER BY q.updated_at DESC
       LIMIT ?`,
      [userId, limit]
    );
  }
}
