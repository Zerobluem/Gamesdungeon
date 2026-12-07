import { GameRepository } from '../../repositories/game.repository.js';
import { PriceRepository } from '../../repositories/price.repository.js';
import { UserRepository } from '../../repositories/user.repository.js';
import { WishlistRepository } from '../../repositories/wishlist.repository.js';
import { AppError } from '../../utils/app-error.js';
import { normalizeTitle } from '../../utils/title-normalizer.js';
import { GameCatalogService, parseGenresJson } from '../games/game-catalog.service.js';
import { PricingService, isUsablePriceRow } from '../pricing/pricing.service.js';

export class WishlistService {
  constructor(
    private readonly wishlistRepo = new WishlistRepository(),
    private readonly gameRepo = new GameRepository(),
    private readonly priceRepo = new PriceRepository(),
    private readonly userRepo = new UserRepository(),
    private readonly catalogService = new GameCatalogService(),
    private readonly pricingService = new PricingService()
  ) {}

  async getWishlist(userId: string) {
    const [items, user] = await Promise.all([
      this.wishlistRepo.findByUser(userId),
      this.userRepo.findById(userId),
    ]);

    const prices = await this.priceRepo.findBestPricesForGames(items.map((i) => i.game_id));
    const bestPriceByGame = new Map<
      string,
      {
        store: string;
        currentPrice: number;
        originalPrice: number;
        discountPercentage: number;
        priceUrl: string | null;
        updatedAt: string;
      }
    >();

    for (const p of prices) {
      if (!isUsablePriceRow(p)) continue;
      const existing = bestPriceByGame.get(p.game_id);
      if (!existing || Number(p.current_price) < existing.currentPrice) {
        bestPriceByGame.set(p.game_id, {
          store: p.store,
          currentPrice: Number(p.current_price),
          originalPrice: Number(p.original_price),
          discountPercentage: p.discount_percentage,
          priceUrl: p.price_url,
          updatedAt: p.updated_at,
        });
      }
    }

    const preferredCurrency = user?.preferred_currency || 'USD';
    const conversion = await this.pricingService.getConversionRate(preferredCurrency);

    let totalEstimatedUsd = 0;
    let dealsMatchedCount = 0;

    const enriched = items.map((w) => {
      const best = bestPriceByGame.get(w.game_id) ?? null;
      if (best) {
        totalEstimatedUsd += best.currentPrice;
      }
      const targetPrice = w.target_price !== null ? Number(w.target_price) : null;
      const meetsTarget =
        best !== null && targetPrice !== null && best.currentPrice <= targetPrice;
      if (meetsTarget) dealsMatchedCount++;

      return {
        id: w.id,
        gameId: w.game_id,
        title: w.title,
        coverImage: w.cover_image,
        genres: parseGenresJson(w.genres),
        releaseDate: w.release_date,
        targetPrice,
        currency: w.currency,
        createdAt: w.created_at,
        currentBestPrice: best,
        meetsTargetPrice: meetsTarget,
        priceStatus: !best
          ? 'price_unavailable'
          : meetsTarget
            ? 'target_met'
            : best.discountPercentage > 0
              ? 'on_sale'
              : 'tracking',
      };
    });

    return {
      items: enriched,
      summary: {
        totalCount: enriched.length,
        dealsMatchedCount,
        totalEstimatedCurrentValue: Number((totalEstimatedUsd * conversion.rate).toFixed(2)),
        currency: conversion.effectiveCurrency,
        isEstimate: true,
      },
    };
  }

  async addToWishlist(
    userId: string,
    input: { gameId?: string; title?: string; targetPrice?: number | null; currency?: string }
  ) {
    let targetGameId = input.gameId;

    if (targetGameId) {
      const game = await this.gameRepo.findById(targetGameId);
      if (!game) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');
    } else if (input.title) {
      const norm = normalizeTitle(input.title);
      let game = await this.gameRepo.findByNormalizedTitle(norm.baseNormalized, norm.editionTag);
      if (!game) {
        game = await this.gameRepo.create({
          title: input.title.trim(),
          normalizedTitle: norm.baseNormalized,
          editionTag: norm.editionTag,
          metadataSource: 'none',
        });
      }
      targetGameId = game.id;
      await this.catalogService
        .enrichGameMetadata(game.id)
        .catch((err) =>
          console.warn('[GameVault] Wishlist metadata enrichment failed.', err)
        );
    } else {
      throw new AppError(400, 'INVALID_WISHLIST_INPUT', 'Provide either gameId or title.');
    }

    const row = await this.wishlistRepo.upsert({
      userId,
      gameId: targetGameId,
      targetPrice: input.targetPrice ?? null,
      currency: input.currency || 'USD',
    });

    // Warm price cache lazily
    await this.pricingService.getGamePrices(targetGameId, row.currency, false).catch(() => {});
    return row;
  }

  async updateWishlistItem(
    userId: string,
    gameId: string,
    updates: { targetPrice?: number | null; currency?: string }
  ) {
    const existing = await this.wishlistRepo.findByUserAndGame(userId, gameId);
    if (!existing) throw new AppError(404, 'WISHLIST_ITEM_NOT_FOUND', 'Wishlist item not found.');

    return this.wishlistRepo.upsert({
      userId,
      gameId,
      targetPrice: updates.targetPrice !== undefined ? updates.targetPrice : existing.target_price,
      currency: updates.currency ?? existing.currency,
    });
  }

  async removeWishlistItem(userId: string, gameId: string) {
    const removed = await this.wishlistRepo.remove(userId, gameId);
    if (removed === 0) {
      throw new AppError(404, 'WISHLIST_ITEM_NOT_FOUND', 'Wishlist item not found.');
    }
  }
}
