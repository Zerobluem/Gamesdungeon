import { LibraryRepository } from '../../repositories/library.repository.js';
import { PlatformRepository } from '../../repositories/platform.repository.js';
import { PriceRepository } from '../../repositories/price.repository.js';
import { SyncHistoryRepository } from '../../repositories/sync-history.repository.js';
import { parseGenresJson } from '../games/game-catalog.service.js';
import { PricingService } from '../pricing/pricing.service.js';

export function toComparableTimestamp(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export class AnalyticsService {
  constructor(
    private readonly libraryRepo = new LibraryRepository(),
    private readonly platformRepo = new PlatformRepository(),
    private readonly priceRepo = new PriceRepository(),
    private readonly syncHistoryRepo = new SyncHistoryRepository(),
    private readonly pricingService = new PricingService()
  ) {}

  async getOverview(userId: string) {
    const [rows, valuation, syncs] = await Promise.all([
      this.libraryRepo.getAllUserLibraryRows(userId),
      this.pricingService.getCollectionValuation(userId),
      this.syncHistoryRepo.listByUser(userId, 5),
    ]);

    const byGame = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byGame.get(r.game_id) ?? [];
      list.push(r);
      byGame.set(r.game_id, list);
    }

    const steamCount = rows.filter((r) => r.platform_slug === 'steam').length;
    const epicCount = rows.filter((r) => r.platform_slug === 'epic').length;
    const duplicateGamesCount = [...byGame.values()].filter(
      (copies) => new Set(copies.map((c) => c.platform_id)).size > 1
    ).length;

    const totalPlaytimeMinutes = rows.reduce((sum, r) => sum + (r.playtime_minutes ?? 0), 0);
    const unplayedGamesCount = [...byGame.values()].filter(
      (copies) => copies.reduce((s, c) => s + (c.playtime_minutes ?? 0), 0) === 0
    ).length;

    const recentlyPlayed = [...rows]
      .filter((r) => (r.recent_playtime_minutes ?? 0) > 0)
      .sort((a, b) => (b.recent_playtime_minutes ?? 0) - (a.recent_playtime_minutes ?? 0))
      .slice(0, 5)
      .map((r) => ({
        gameId: r.game_id,
        title: r.title,
        coverImage: r.cover_image,
        platform: r.platform_slug,
        recentPlaytimeMinutes: r.recent_playtime_minutes ?? 0,
        totalPlaytimeMinutes: r.playtime_minutes ?? 0,
      }));

    const mostPlayed = [...byGame.entries()]
      .map(([gameId, copies]) => ({
        gameId,
        title: copies[0].title,
        coverImage: copies[0].cover_image,
        platforms: copies.map((c) => c.platform_slug),
        playtimeMinutes: copies.reduce((s, c) => s + (c.playtime_minutes ?? 0), 0),
      }))
      .filter((g) => g.playtimeMinutes > 0)
      .sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
      .slice(0, 5);

    return {
      totalUniqueGames: byGame.size,
      totalOwnershipEntries: rows.length,
      steamGamesCount: steamCount,
      epicGamesCount: epicCount,
      duplicateGamesCount,
      totalPlaytimeMinutes,
      totalPlaytimeHours: Number((totalPlaytimeMinutes / 60).toFixed(1)),
      unplayedGamesCount,
      estimatedCollectionValue: valuation.estimatedCurrentMarketValue,
      estimatedRetailValue: valuation.estimatedRetailValue,
      currency: valuation.conversion.effectiveCurrency,
      isValuationEstimate: true,
      recentlyPlayed,
      mostPlayed,
      recentSyncs: syncs,
    };
  }

  async getPlaytimeAnalytics(userId: string) {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const byGame = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byGame.get(r.game_id) ?? [];
      list.push(r);
      byGame.set(r.game_id, list);
    }

    const totalMinutes = rows.reduce((s, r) => s + (r.playtime_minutes ?? 0), 0);
    const gameTotals = [...byGame.entries()].map(([gameId, copies]) => ({
      gameId,
      title: copies[0].title,
      coverImage: copies[0].cover_image,
      platforms: copies.map((c) => c.platform_slug),
      playtimeMinutes: copies.reduce((s, c) => s + (c.playtime_minutes ?? 0), 0),
      recentPlaytimeMinutes: copies.reduce((s, c) => s + (c.recent_playtime_minutes ?? 0), 0),
    }));

    const top5 = [...gameTotals]
      .filter((g) => g.playtimeMinutes > 0)
      .sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
      .slice(0, 5);

    const zeroPlaytimeCount = gameTotals.filter((g) => g.playtimeMinutes === 0).length;
    const playedGamesCount = gameTotals.length - zeroPlaytimeCount;
    const recentGames = gameTotals
      .filter((g) => g.recentPlaytimeMinutes > 0)
      .sort((a, b) => b.recentPlaytimeMinutes - a.recentPlaytimeMinutes);

    const platformDistribution = [
      {
        platform: 'Steam',
        slug: 'steam',
        minutes: rows
          .filter((r) => r.platform_slug === 'steam')
          .reduce((s, r) => s + (r.playtime_minutes ?? 0), 0),
      },
      {
        platform: 'Epic Games Store',
        slug: 'epic',
        minutes: rows
          .filter((r) => r.platform_slug === 'epic')
          .reduce((s, r) => s + (r.playtime_minutes ?? 0), 0),
      },
    ];

    return {
      totalMinutes,
      totalHours: Number((totalMinutes / 60).toFixed(1)),
      averageMinutesPerGame:
        gameTotals.length > 0 ? Math.round(totalMinutes / gameTotals.length) : 0,
      averageMinutesPerPlayedGame:
        playedGamesCount > 0 ? Math.round(totalMinutes / playedGamesCount) : 0,
      mostPlayedGame: top5[0] ?? null,
      topFiveGames: top5,
      recentlyPlayedGames: recentGames,
      zeroPlaytimeCount,
      platformDistribution,
    };
  }

  async getGenreAnalytics(userId: string) {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const byGame = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byGame.get(r.game_id) ?? [];
      list.push(r);
      byGame.set(r.game_id, list);
    }

    const genreStats = new Map<string, { count: number; playtimeMinutes: number }>();
    for (const copies of byGame.values()) {
      const genres = parseGenresJson(copies[0].genres);
      const effectiveGenres = genres.length > 0 ? genres : ['Uncategorized'];
      const minutes = copies.reduce((s, c) => s + (c.playtime_minutes ?? 0), 0);
      for (const genre of effectiveGenres) {
        const entry = genreStats.get(genre) ?? { count: 0, playtimeMinutes: 0 };
        entry.count += 1;
        entry.playtimeMinutes += minutes;
        genreStats.set(genre, entry);
      }
    }

    const items = [...genreStats.entries()]
      .map(([genre, stats]) => ({
        genre,
        gameCount: stats.count,
        playtimeMinutes: stats.playtimeMinutes,
        playtimeHours: Number((stats.playtimeMinutes / 60).toFixed(1)),
        percentageOfCollection:
          byGame.size > 0 ? Number(((stats.count / byGame.size) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.gameCount - a.gameCount);

    return {
      totalGenres: items.length,
      genres: items,
    };
  }

  async getPlatformAnalytics(userId: string) {
    const [platforms, rows] = await Promise.all([
      this.platformRepo.findAll(),
      this.libraryRepo.getAllUserLibraryRows(userId),
    ]);
    const prices = await this.priceRepo.findBestPricesForGames([
      ...new Set(rows.map((r) => r.game_id)),
    ]);
    const bestPriceByGame = new Map<string, number>();
    for (const p of prices) {
      const cur = bestPriceByGame.get(p.game_id);
      if (cur === undefined || Number(p.current_price) < cur) {
        bestPriceByGame.set(p.game_id, Number(p.current_price));
      }
    }

    const byGamePlatforms = new Map<string, Set<number>>();
    for (const r of rows) {
      const set = byGamePlatforms.get(r.game_id) ?? new Set<number>();
      set.add(r.platform_id);
      byGamePlatforms.set(r.game_id, set);
    }

    const stats = platforms.map((p) => {
      const pRows = rows.filter((r) => r.platform_id === p.id);
      const playtimeMinutes = pRows.reduce((s, r) => s + (r.playtime_minutes ?? 0), 0);
      const estimatedValueUsd = pRows.reduce(
        (s, r) => s + (bestPriceByGame.get(r.game_id) ?? 0),
        0
      );
      const duplicateCount = pRows.filter(
        (r) => (byGamePlatforms.get(r.game_id)?.size ?? 1) > 1
      ).length;

      return {
        platformId: p.id,
        name: p.name,
        slug: p.slug,
        gameCount: pRows.length,
        percentage: rows.length > 0 ? Number(((pRows.length / rows.length) * 100).toFixed(1)) : 0,
        playtimeMinutes,
        playtimeHours: Number((playtimeMinutes / 60).toFixed(1)),
        estimatedValueUsd: Number(estimatedValueUsd.toFixed(2)),
        duplicateCount,
      };
    });

    return {
      totalOwnershipEntries: rows.length,
      platforms: stats,
    };
  }

  async getBacklogAnalytics(userId: string) {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const byGame = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byGame.get(r.game_id) ?? [];
      list.push(r);
      byGame.set(r.game_id, list);
    }

    let neverPlayed = 0;
    let underOneHour = 0;
    let underFiveHours = 0;
    let playedFivePlusHours = 0;
    let unknownPlaytime = 0;
    const notPlayedRecently: Array<{
      gameId: string;
      title: string;
      coverImage: string | null;
      playtimeMinutes: number | null;
      importedAt: string;
    }> = [];
    const oldestUnplayed: Array<{
      gameId: string;
      title: string;
      coverImage: string | null;
      releaseDate: string | null;
      importedAt: string;
      platforms: string[];
    }> = [];

    for (const [gameId, copies] of byGame.entries()) {
      const hasKnown = copies.some((c) => c.playtime_minutes !== null);
      const totalMinutes = copies.reduce((s, c) => s + (c.playtime_minutes ?? 0), 0);
      const recentMinutes = copies.reduce((s, c) => s + (c.recent_playtime_minutes ?? 0), 0);

      if (!hasKnown) {
        unknownPlaytime++;
      } else if (totalMinutes === 0) {
        neverPlayed++;
        oldestUnplayed.push({
          gameId,
          title: copies[0].title,
          coverImage: copies[0].cover_image,
          releaseDate: copies[0].release_date,
          importedAt: copies[0].imported_at,
          platforms: copies.map((c) => c.platform_slug),
        });
      } else if (totalMinutes < 60) {
        underOneHour++;
      } else if (totalMinutes < 300) {
        underFiveHours++;
      } else {
        playedFivePlusHours++;
      }

      if (recentMinutes === 0 && totalMinutes > 0) {
        notPlayedRecently.push({
          gameId,
          title: copies[0].title,
          coverImage: copies[0].cover_image,
          playtimeMinutes: totalMinutes,
          importedAt: copies[0].imported_at,
        });
      }
    }

    oldestUnplayed.sort((a, b) => {
      // MySQL returns DATE/TIMESTAMP columns as Date objects, the embedded
      // driver returns strings: normalize before comparing.
      const dA = toComparableTimestamp(a.releaseDate || a.importedAt);
      const dB = toComparableTimestamp(b.releaseDate || b.importedAt);
      return dA.localeCompare(dB);
    });

    return {
      totalUniqueGames: byGame.size,
      neverPlayedCount: neverPlayed,
      underOneHourCount: underOneHour,
      underFiveHoursCount: underFiveHours,
      playedFivePlusHoursCount: playedFivePlusHours,
      unknownPlaytimeCount: unknownPlaytime,
      notPlayedRecentlyCount: notPlayedRecently.length,
      oldestUnplayedGames: oldestUnplayed.slice(0, 10),
    };
  }

  async getValueAnalytics(userId: string, currency?: string) {
    return this.pricingService.getCollectionValuation(userId, currency);
  }
}
