import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { CurrencyRateRow, GamePriceRow } from '../models/price.model.js';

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

  async upsertGamePrice(
    data: {
      gameId: string;
      store: string;
      region?: string;
      currency?: string;
      currentPrice: number;
      originalPrice: number;
      discountPercentage: number;
      priceUrl?: string | null;
      source: GamePriceRow['source'];
    },
    db: DbClient = getDb()
  ): Promise<void> {
    const region = data.region || 'US';
    const existing = await db.queryOne<GamePriceRow>(
      'SELECT * FROM game_prices WHERE game_id = ? AND store = ? AND region = ? LIMIT 1',
      [data.gameId, data.store, region]
    );
    if (existing) {
      await db.execute(
        `UPDATE game_prices
         SET currency = ?, current_price = ?, original_price = ?, discount_percentage = ?,
             price_url = ?, source = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          data.currency || 'USD',
          data.currentPrice,
          data.originalPrice,
          data.discountPercentage,
          data.priceUrl ?? null,
          data.source,
          existing.id,
        ]
      );
      return;
    }

    await db.execute(
      `INSERT INTO game_prices
       (id, game_id, store, region, currency, current_price, original_price, discount_percentage, price_url, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      ]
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
