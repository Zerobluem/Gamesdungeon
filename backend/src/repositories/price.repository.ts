import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { CurrencyRateRow, GamePriceRow, PriceStatus } from '../models/price.model.js';

export interface UpsertGamePriceInput {
  gameId: string;
  store: string;
  region?: string;
  currency?: string;
  currentPrice: number;
  originalPrice: number;
  discountPercentage: number;
  priceUrl?: string | null;
  source: GamePriceRow['source'];
  matchConfidence?: number;
  matchMethod?: string;
  status?: PriceStatus;
  providerGameRef?: string | null;
}

export interface RecentPriceRow extends GamePriceRow {
  title: string;
}

export class PriceRepository {
  async findPricesForGame(gameId: string, db: DbClient = getDb()): Promise<GamePriceRow[]> {
    return db.query<GamePriceRow>(
      'SELECT * FROM game_prices WHERE game_id = ? ORDER BY current_price ASC',
      [gameId]
    );
  }

  async findBestPricesForGames(gameIds: string[], db: DbClient = getDb()): Promise<GamePriceRow[]> {
    if (gameIds.length === 0) return [];
    const placeholders = gameIds.map(() => '?').join(',');
    return db.query<GamePriceRow>(
      `SELECT * FROM game_prices WHERE game_id IN (${placeholders}) ORDER BY current_price ASC`,
      gameIds
    );
  }

  async upsertGamePrice(data: UpsertGamePriceInput, db: DbClient = getDb()): Promise<void> {
    const region = data.region || 'US';
    const existing = await db.queryOne<GamePriceRow>(
      'SELECT * FROM game_prices WHERE game_id = ? AND store = ? AND region = ? LIMIT 1',
      [data.gameId, data.store, region]
    );
    if (existing) {
      await db.execute(
        `UPDATE game_prices
         SET currency = ?, current_price = ?, original_price = ?, discount_percentage = ?,
             price_url = ?, source = ?, match_confidence = ?, match_method = ?, status = ?,
             provider_game_ref = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          data.currency || 'USD',
          data.currentPrice,
          data.originalPrice,
          data.discountPercentage,
          data.priceUrl ?? null,
          data.source,
          data.matchConfidence ?? 1,
          data.matchMethod ?? 'legacy',
          data.status ?? 'available',
          data.providerGameRef ?? null,
          existing.id,
        ]
      );
      return;
    }

    await db.execute(
      `INSERT INTO game_prices
       (id, game_id, store, region, currency, current_price, original_price, discount_percentage,
        price_url, source, match_confidence, match_method, status, provider_game_ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        data.gameId,
        data.store,
        region,
        data.currency || 'USD',
        data.currentPrice,
        data.originalPrice,
        data.discountPercentage,
        data.priceUrl ?? null,
        data.source,
        data.matchConfidence ?? 1,
        data.matchMethod ?? 'legacy',
        data.status ?? 'available',
        data.providerGameRef ?? null,
      ]
    );
  }

  async getStatusCountsForUser(
    userId: string,
    db: DbClient = getDb()
  ): Promise<Array<{ status: string; count: number }>> {
    return db.query<{ status: string; count: number }>(
      `SELECT gp.status, COUNT(*) AS count
       FROM game_prices gp
       WHERE gp.game_id IN (SELECT DISTINCT game_id FROM user_games WHERE user_id = ?)
       GROUP BY gp.status`,
      [userId]
    );
  }

  async countPricedGamesForUser(
    userId: string,
    minConfidence: number,
    db: DbClient = getDb()
  ): Promise<number> {
    const row = await db.queryOne<{ count: number }>(
      `SELECT COUNT(DISTINCT gp.game_id) AS count
       FROM game_prices gp
       WHERE gp.game_id IN (SELECT DISTINCT game_id FROM user_games WHERE user_id = ?)
         AND gp.status IN ('available', 'free_to_play')
         AND gp.currency = 'USD'
         AND gp.match_confidence >= ?`,
      [userId, minConfidence]
    );
    return Number(row?.count ?? 0);
  }

  async getRecentPricesForUser(
    userId: string,
    limit = 25,
    db: DbClient = getDb()
  ): Promise<RecentPriceRow[]> {
    return db.query<RecentPriceRow>(
      `SELECT DISTINCT gp.id, gp.game_id, gp.store, gp.region, gp.currency, gp.current_price,
              gp.original_price, gp.discount_percentage, gp.price_url, gp.source,
              gp.match_confidence, gp.match_method, gp.status, gp.provider_game_ref,
              gp.updated_at, g.title
       FROM game_prices gp
       INNER JOIN games g ON g.id = gp.game_id
       WHERE gp.game_id IN (SELECT DISTINCT game_id FROM user_games WHERE user_id = ?)
       ORDER BY gp.updated_at DESC, gp.id DESC
       LIMIT ?`,
      [userId, limit]
    );
  }

  async getCurrencyRate(
    baseCurrency: string,
    targetCurrency: string,
    db: DbClient = getDb()
  ): Promise<CurrencyRateRow | null> {
    return db.queryOne<CurrencyRateRow>(
      'SELECT * FROM currency_rates WHERE base_currency = ? AND target_currency = ? LIMIT 1',
      [baseCurrency, targetCurrency]
    );
  }

  async upsertCurrencyRate(
    baseCurrency: string,
    targetCurrency: string,
    rate: number,
    db: DbClient = getDb()
  ): Promise<void> {
    const existing = await this.getCurrencyRate(baseCurrency, targetCurrency, db);
    if (existing) {
      await db.execute(
        'UPDATE currency_rates SET rate = ?, updated_at = CURRENT_TIMESTAMP WHERE base_currency = ? AND target_currency = ?',
        [rate, baseCurrency, targetCurrency]
      );
      return;
    }
    await db.execute(
      'INSERT INTO currency_rates (base_currency, target_currency, rate) VALUES (?, ?, ?)',
      [baseCurrency, targetCurrency, rate]
    );
  }
}
