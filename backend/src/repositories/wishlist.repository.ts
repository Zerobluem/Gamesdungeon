import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { WishlistRow } from '../models/wishlist.model.js';

export interface WishlistJoinedRow extends WishlistRow {
  title: string;
  cover_image: string | null;
  genres: string | null;
  release_date: string | null;
}

export class WishlistRepository {
  async findByUser(userId: string, db: DbClient = getDb()): Promise<WishlistJoinedRow[]> {
    return db.query<WishlistJoinedRow>(
      `SELECT w.*, g.title, g.cover_image, g.genres, g.release_date
       FROM wishlist w
       INNER JOIN games g ON g.id = w.game_id
       WHERE w.user_id = ?
       ORDER BY w.created_at DESC`,
      [userId]
    );
  }

  async findByUserAndGame(
    userId: string,
    gameId: string,
    db: DbClient = getDb()
  ): Promise<WishlistRow | null> {
    return db.queryOne<WishlistRow>(
      'SELECT * FROM wishlist WHERE user_id = ? AND game_id = ? LIMIT 1',
      [userId, gameId]
    );
  }

  async upsert(
    data: { userId: string; gameId: string; targetPrice: number | null; currency: string },
    db: DbClient = getDb()
  ): Promise<WishlistRow> {
    const existing = await this.findByUserAndGame(data.userId, data.gameId, db);
    if (existing) {
      await db.execute(
        `UPDATE wishlist SET target_price = ?, currency = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [data.targetPrice, data.currency, existing.id, data.userId]
      );
      return (await this.findByUserAndGame(data.userId, data.gameId, db))!;
    }

    const id = randomUUID();
    await db.execute(
      'INSERT INTO wishlist (id, user_id, game_id, target_price, currency) VALUES (?, ?, ?, ?, ?)',
      [id, data.userId, data.gameId, data.targetPrice, data.currency]
    );
    return (await this.findByUserAndGame(data.userId, data.gameId, db))!;
  }

  async remove(userId: string, gameId: string, db: DbClient = getDb()): Promise<number> {
    const res = await db.execute('DELETE FROM wishlist WHERE user_id = ? AND game_id = ?', [
      userId,
      gameId,
    ]);
    return res.affectedRows;
  }
}
