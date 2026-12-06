import { CURRENCY_CACHE_TTL_MS, PRICE_CACHE_TTL_MS } from '../../config/constants.js';
import { GameRepository } from '../../repositories/game.repository.js';
import { LibraryRepository } from '../../repositories/library.repository.js';
import { PriceRepository } from '../../repositories/price.repository.js';
import { UserRepository } from '../../repositories/user.repository.js';
import { AppError } from '../../utils/app-error.js';
import { CheapSharkClient } from './cheapshark.client.js';
import { FrankfurterClient } from './frankfurter.client.js';

export interface ConversionResult {
  targetCurrency: string;
  effectiveCurrency: string;
  rate: number;
  isEstimate: boolean;
  conversionSource: string;
  unavailableReason?: string;
}

export class PricingService {
  constructor(
    private readonly priceRepo = new PriceRepository(),
    private readonly gameRepo = new GameRepository(),
    private readonly libraryRepo = new LibraryRepository(),
    private readonly userRepo = new UserRepository(),
    private readonly cheapSharkClient = new CheapSharkClient(),
    private readonly frankfurterClient = new FrankfurterClient()
  ) {}

  async getConversionRate(targetCurrency = 'USD'): Promise<ConversionResult> {
    const code = targetCurrency.toUpperCase();
    if (code === 'USD') {
      return {
        targetCurrency: 'USD',
        effectiveCurrency: 'USD',
        rate: 1,
        isEstimate: false,
        conversionSource: 'Original USD storefront pricing',
      };
    }

    const cached = await this.priceRepo.getCurrencyRate('USD', code);
    if (cached) {
      const ageMs = Date.now() - new Date(cached.updated_at).getTime();
      if (ageMs < CURRENCY_CACHE_TTL_MS) {
        return {
          targetCurrency: code,
          effectiveCurrency: code,
          rate: Number(cached.rate),
          isEstimate: true,
          conversionSource: 'Frankfurter (ECB reference rate — estimated)',
        };
      }
    }

    const latestRates = await this.frankfurterClient.getLatestUsdRates();
    for (const [curr, rate] of Object.entries(latestRates)) {
      await this.priceRepo.upsertCurrencyRate('USD', curr, Number(rate)).catch(() => {});
    }

    if (typeof latestRates[code] === 'number') {
      return {
        targetCurrency: code,
        effectiveCurrency: code,
        rate: latestRates[code],
        isEstimate: true,
        conversionSource: 'Frankfurter (ECB reference rate — estimated)',
      };
    }

    return {
      targetCurrency: code,
      effectiveCurrency: 'USD',
      rate: 1,
      isEstimate: true,
      conversionSource: 'Original USD (conversion unavailable)',
      unavailableReason: `${code} is not provided by Frankfurter/ECB reference rates. Showing original USD values.`,
    };
  }

  async getGamePrices(gameId: string, preferredCurrency = 'USD', refresh = false) {
    const game = await this.gameRepo.findById(gameId);
    if (!game) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');

    let cached = await this.priceRepo.findPricesForGame(gameId);
    const isStale =
      cached.length === 0 ||
      Date.now() - new Date(cached[0].updated_at).getTime() > PRICE_CACHE_TTL_MS;

    if (refresh || isStale) {
      const deals = await this.cheapSharkClient.findDealsByTitle(game.title);
      for (const d of deals) {
        await this.priceRepo.upsertGamePrice({
          gameId,
          store: d.store,
          currency: 'USD',
          currentPrice: d.currentPrice,
          originalPrice: d.originalPrice,
          discountPercentage: d.discountPercentage,
          priceUrl: d.priceUrl,
          source: 'cheapshark',
        });
      }
      cached = await this.priceRepo.findPricesForGame(gameId);
    }

    const conversion = await this.getConversionRate(preferredCurrency);

    return {
      gameId,
      title: game.title,
      conversion,
      prices: cached.map((p) => ({
        id: p.id,
        store: p.store,
        originalCurrency: p.currency,
        originalCurrentPrice: Number(p.current_price),
        originalRetailPrice: Number(p.original_price),
        convertedCurrentPrice: Number((Number(p.current_price) * conversion.rate).toFixed(2)),
        convertedRetailPrice: Number((Number(p.original_price) * conversion.rate).toFixed(2)),
        effectiveCurrency: conversion.effectiveCurrency,
        discountPercentage: p.discount_percentage,
        priceUrl: p.price_url,
        source: p.source,
        updatedAt: p.updated_at,
      })),
    };
  }

  async getCollectionValuation(userId: string, requestedCurrency?: string) {
    const user = await this.userRepo.findById(userId);
    const targetCurrency = (requestedCurrency || user?.preferred_currency || 'USD').toUpperCase();
    const conversion = await this.getConversionRate(targetCurrency);

    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const uniqueGameIds = [...new Set(rows.map((r) => r.game_id))];
    const cachedPrices = await this.priceRepo.findBestPricesForGames(uniqueGameIds);

    // Refresh up to 10 uncached games lazily without blocking large libraries
    const pricedSet = new Set(cachedPrices.map((p) => p.game_id));
    const missingGameIds = uniqueGameIds.filter((id) => !pricedSet.has(id)).slice(0, 8);
    if (missingGameIds.length > 0) {
      for (const gid of missingGameIds) {
        const gameRow = rows.find((r) => r.game_id === gid);
        if (!gameRow) continue;
        const deals = await this.cheapSharkClient.findDealsByTitle(gameRow.title);
        for (const d of deals) {
          await this.priceRepo.upsertGamePrice({
            gameId: gid,
            store: d.store,
            currency: 'USD',
            currentPrice: d.currentPrice,
            originalPrice: d.originalPrice,
            discountPercentage: d.discountPercentage,
            priceUrl: d.priceUrl,
            source: 'cheapshark',
          });
        }
      }
    }

    const allPrices = await this.priceRepo.findBestPricesForGames(uniqueGameIds);
    const bestPriceByGame = new Map<
      string,
      { current: number; original: number; discount: number }
    >();
    for (const p of allPrices) {
      const existing = bestPriceByGame.get(p.game_id);
      if (!existing || Number(p.current_price) < existing.current) {
        bestPriceByGame.set(p.game_id, {
          current: Number(p.current_price),
          original: Number(p.original_price),
          discount: p.discount_percentage,
        });
      }
    }

    // Aggregate per unique game for market/retail value (avoids inflating value by duplicates)
    let estimatedMarketValueUsd = 0;
    let estimatedRetailValueUsd = 0;
    let unplayedValueUsd = 0;
    let duplicateValueUsd = 0;
    let pricedGamesCount = 0;
    let discountSum = 0;

    const byGame = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byGame.get(r.game_id) ?? [];
      list.push(r);
      byGame.set(r.game_id, list);
    }

    for (const [gameId, copies] of byGame.entries()) {
      const p = bestPriceByGame.get(gameId);
      const totalPlaytime = copies.reduce((s, c) => s + (c.playtime_minutes ?? 0), 0);
      if (p) {
        pricedGamesCount++;
        estimatedMarketValueUsd += p.current;
        estimatedRetailValueUsd += p.original;
        discountSum += p.discount;
        if (totalPlaytime === 0) unplayedValueUsd += p.current;
        const distinctPlatforms = new Set(copies.map((c) => c.platform_id)).size;
        if (distinctPlatforms > 1) {
          duplicateValueUsd += p.current * (distinctPlatforms - 1);
        }
      }
    }

    // Actual spending: ONLY sum verified/user-entered purchase_price
    const recordedPurchases = rows.filter((r) => r.purchase_price !== null);
    const recordedSpendingUsd = recordedPurchases.reduce(
      (sum, r) => sum + Number(r.purchase_price ?? 0),
      0
    );

    const convert = (usd: number) => Number((usd * conversion.rate).toFixed(2));
    const estimatedSavingsUsd = Math.max(0, estimatedRetailValueUsd - estimatedMarketValueUsd);

    return {
      isEstimate: true,
      disclaimer:
        'Collection values are estimates based on cached storefront prices (CheapShark) and exclude unpriced titles. Actual spending only counts user-recorded purchases.',
      conversion,
      pricedGamesCount,
      unpricedGamesCount: uniqueGameIds.length - pricedGamesCount,
      totalUniqueGames: uniqueGameIds.length,
      estimatedCurrentMarketValue: convert(estimatedMarketValueUsd),
      estimatedRetailValue: convert(estimatedRetailValueUsd),
      estimatedSavings: convert(estimatedSavingsUsd),
      unplayedCollectionValue: convert(unplayedValueUsd),
      duplicateCollectionValue: convert(duplicateValueUsd),
      recordedActualSpending: recordedPurchases.length > 0 ? convert(recordedSpendingUsd) : null,
      recordedPurchasesCount: recordedPurchases.length,
      averageGamePrice:
        pricedGamesCount > 0 ? convert(estimatedMarketValueUsd / pricedGamesCount) : 0,
      averageDiscountPercentage:
        pricedGamesCount > 0 ? Number((discountSum / pricedGamesCount).toFixed(1)) : 0,
    };
  }

  async getDealsForUser(userId: string) {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const gameIds = [...new Set(rows.map((r) => r.game_id))];
    const prices = await this.priceRepo.findBestPricesForGames(gameIds);
    const titleById = new Map(rows.map((r) => [r.game_id, r.title]));

    return prices
      .filter((p) => p.discount_percentage > 0)
      .sort((a, b) => b.discount_percentage - a.discount_percentage)
      .slice(0, 20)
      .map((p) => ({
        gameId: p.game_id,
        title: titleById.get(p.game_id) || 'Unknown',
        store: p.store,
        currency: p.currency,
        currentPrice: Number(p.current_price),
        originalPrice: Number(p.original_price),
        discountPercentage: p.discount_percentage,
        priceUrl: p.price_url,
        updatedAt: p.updated_at,
      }));
  }

  async getSupportedCurrencies() {
    return this.frankfurterClient.getSupportedCurrencies();
  }
}
