import { env } from '../../config/env.js';
import { AchievementRepository } from '../../repositories/achievement.repository.js';
import { GameRepository } from '../../repositories/game.repository.js';
import { PlatformRepository } from '../../repositories/platform.repository.js';
import { SyncHistoryRepository } from '../../repositories/sync-history.repository.js';
import { AppError } from '../../utils/app-error.js';
import { LibraryService } from '../library/library.service.js';
import { SteamApiClient } from './steam/steam-api.client.js';
import { SteamService } from './steam/steam.service.js';

export class PlatformIntegrationService {
  constructor(
    private readonly platformRepo = new PlatformRepository(),
    private readonly syncHistoryRepo = new SyncHistoryRepository(),
    private readonly gameRepo = new GameRepository(),
    private readonly achievementRepo = new AchievementRepository(),
    private readonly steamApiClient = new SteamApiClient(),
    private readonly steamService = new SteamService(),
    private readonly libraryService = new LibraryService()
  ) {}

  async getPlatformStatuses(userId: string) {
    const [platforms, linkedAccounts, history] = await Promise.all([
      this.platformRepo.findAll(),
      this.platformRepo.findLinkedAccountsByUser(userId),
      this.syncHistoryRepo.listByUser(userId, 10),
    ]);

    return {
      steamApiConfigured: Boolean(env.STEAM_API_KEY),
      platforms: platforms.map((p) => {
        const link = linkedAccounts.find((l) => l.platform_id === p.id);
        const defaultStatus = p.slug === 'epic' ? 'not_imported' : 'disconnected';
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          integrationType: p.integration_type,
          connectionStatus: link?.connection_status ?? defaultStatus,
          externalId: link?.external_id ?? null,
          externalUsername: link?.external_username ?? null,
          externalAvatar: link?.external_avatar ?? null,
          profileUrl: link?.profile_url ?? null,
          connectedAt: link?.connected_at ?? null,
          lastSyncedAt: link?.last_synced_at ?? null,
        };
      }),
      recentSyncs: history.map((h) => ({
        id: h.id,
        platformId: h.platform_id,
        platformName: h.platform_name,
        platformSlug: h.platform_slug,
        status: h.status,
        gamesImported: h.games_imported,
        gamesUpdated: h.games_updated,
        errorMessage: h.error_message,
        startedAt: h.started_at,
        completedAt: h.completed_at,
      })),
    };
  }

  async completeSteamLink(userId: string, steamId: string) {
    const steamPlatform = await this.platformRepo.findBySlug('steam');
    if (!steamPlatform) throw new AppError(500, 'PLATFORM_MISSING', 'Steam platform missing.');

    const existingOwner = await this.platformRepo.findByExternalAccount(steamPlatform.id, steamId);
    if (existingOwner && existingOwner.user_id !== userId) {
      throw new AppError(
        409,
        'STEAM_ALREADY_LINKED',
        'This Steam account is already linked to another GameVault user.'
      );
    }

    const summary = await this.steamApiClient.getPlayerSummary(steamId);
    const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const linked = await this.platformRepo.upsertLinkedAccount({
      userId,
      platformId: steamPlatform.id,
      externalId: steamId,
      externalUsername: summary?.personaname || `Steam User ${steamId.slice(-4)}`,
      externalAvatar: summary?.avatarfull || null,
      profileUrl: summary?.profileurl || `https://steamcommunity.com/profiles/${steamId}`,
      connectionStatus: 'connected',
      connectedAt: nowIso,
    });

    return linked;
  }

  async syncSteamLibrary(userId: string) {
    const steamPlatform = await this.platformRepo.findBySlug('steam');
    if (!steamPlatform) throw new AppError(500, 'PLATFORM_MISSING', 'Steam platform missing.');

    const linked = await this.platformRepo.findLinkedAccount(userId, steamPlatform.id);
    if (!linked || linked.connection_status !== 'connected' || !linked.external_id) {
      throw new AppError(400, 'STEAM_NOT_CONNECTED', 'Connect your Steam account first before syncing.');
    }

    const syncId = await this.syncHistoryRepo.createLog({
      userId,
      platformId: steamPlatform.id,
      status: 'in_progress',
    });

    try {
      const { games: rawGames, visibilityWarning } = await this.steamApiClient.getOwnedGames(
        linked.external_id
      );

      if (visibilityWarning && rawGames.length === 0) {
        await this.syncHistoryRepo.completeLog(syncId, {
          status: 'partial',
          gamesImported: 0,
          gamesUpdated: 0,
          errorMessage: visibilityWarning,
        });
        return {
          status: 'partial',
          gamesImported: 0,
          gamesUpdated: 0,
          warning: visibilityWarning,
        };
      }

      const normalized = rawGames.map((g) => this.steamService.normalizeEntry(g));
      const result = await this.libraryService.importNormalizedBatch(userId, 'steam', normalized, {
        enrichExternal: true,
      });

      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      await this.platformRepo.upsertLinkedAccount({
        userId,
        platformId: steamPlatform.id,
        connectionStatus: 'connected',
        lastSyncedAt: nowIso,
      });

      // Best-effort achievement sync for the top 5 most played Steam games.
      // A failure here must never fail the library import that already succeeded.
      try {
        const topPlayedSteam = [...normalized]
          .sort((a, b) => (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0))
          .slice(0, 5);
        for (const item of topPlayedSteam) {
          const canonical = await this.gameRepo.findByPlatformExternalId(
            steamPlatform.id,
            item.externalId
          );
          if (!canonical) continue;
          const achRes = await this.steamApiClient.getPlayerAchievements(
            linked.external_id,
            item.externalId
          );
          for (const a of achRes.achievements.slice(0, 40)) {
            const achId = await this.achievementRepo.upsertGameAchievement({
              gameId: canonical.id,
              externalAchievementId: a.externalId,
              name: a.name,
              description: a.description,
              iconUrl: a.iconUrl,
              globalPercentage: a.globalPercentage,
            });
            await this.achievementRepo.upsertUserAchievement({
              userId,
              gameId: canonical.id,
              achievementId: achId,
              unlocked: a.unlocked,
              unlockedAt: a.unlockedAt,
            });
          }
        }
      } catch (err) {
        console.warn(
          '[GameVault] Steam achievement sync failed; the library import itself was successful.',
          err
        );
      }

      await this.syncHistoryRepo.completeLog(syncId, {
        status: 'success',
        gamesImported: result.imported,
        gamesUpdated: result.updated,
      });

      return {
        status: 'success',
        gamesImported: result.imported,
        gamesUpdated: result.updated,
        totalSteamGames: normalized.length,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Steam synchronization failed.';
      await this.syncHistoryRepo.completeLog(syncId, {
        status: 'failed',
        gamesImported: 0,
        gamesUpdated: 0,
        errorMessage: msg,
      });
      throw err;
    }
  }

  async disconnectSteam(userId: string) {
    const steamPlatform = await this.platformRepo.findBySlug('steam');
    if (!steamPlatform) throw new AppError(500, 'PLATFORM_MISSING', 'Steam platform missing.');
    await this.platformRepo.disconnectAccount(userId, steamPlatform.id);
  }
}
