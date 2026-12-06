import axios from 'axios';
import { env } from '../../../config/env.js';
import { AppError } from '../../../utils/app-error.js';
import { RequestThrottler } from '../../../utils/throttle.js';

export interface SteamPlayerSummary {
  steamid: string;
  personaname: string;
  profileurl: string;
  avatarfull: string;
  communityvisibilitystate: number; // 3 = Public
}

export interface SteamOwnedGameRaw {
  appid: number;
  name?: string;
  playtime_forever?: number;
  playtime_2weeks?: number;
  img_icon_url?: string;
  rtime_last_played?: number;
}

export interface SteamPlayerAchievementRaw {
  apiname: string;
  achieved: number;
  unlocktime: number;
  name?: string;
  description?: string;
}

export interface SteamSchemaAchievementRaw {
  name: string;
  displayName?: string;
  description?: string;
  icon?: string;
  icongray?: string;
}

export class SteamApiClient {
  private readonly throttler = new RequestThrottler(200);
  private readonly baseUrl = 'https://api.steampowered.com';

  private ensureApiKey(): string {
    if (!env.STEAM_API_KEY) {
      throw new AppError(
        503,
        'STEAM_API_KEY_MISSING',
        'STEAM_API_KEY is not configured on the server. Add it to your environment secrets to sync Steam libraries.'
      );
    }
    return env.STEAM_API_KEY;
  }

  async getPlayerSummary(steamId: string): Promise<SteamPlayerSummary | null> {
    if (!env.STEAM_API_KEY) return null;
    try {
      const res = await this.throttler.schedule(() =>
        axios.get(`${this.baseUrl}/ISteamUser/GetPlayerSummaries/v2/`, {
          params: { key: env.STEAM_API_KEY, steamids: steamId },
          timeout: 10000,
        })
      );
      const players: SteamPlayerSummary[] = res.data?.response?.players ?? [];
      return players[0] ?? null;
    } catch {
      return null;
    }
  }

  async getOwnedGames(steamId: string): Promise<{
    games: SteamOwnedGameRaw[];
    visibilityWarning?: string;
  }> {
    const key = this.ensureApiKey();

    try {
      const res = await this.throttler.schedule(() =>
        axios.get(`${this.baseUrl}/IPlayerService/GetOwnedGames/v1/`, {
          params: {
            key,
            steamid: steamId,
            include_appinfo: 1,
            include_played_free_games: 1,
            format: 'json',
          },
          timeout: 15000,
        })
      );

      const responseData = res.data?.response;
      if (!responseData || Object.keys(responseData).length === 0) {
        return {
          games: [],
          visibilityWarning:
            'Steam returned an empty response. Your Steam "Game details" privacy setting is likely set to Private or Friends Only.',
        };
      }

      if (responseData.game_count === 0 && !responseData.games) {
        return { games: [] };
      }

      if (!Array.isArray(responseData.games)) {
        return {
          games: [],
          visibilityWarning:
            'Steam game list is inaccessible. Ensure Steam Profile & Game Details are set to Public.',
        };
      }

      return { games: responseData.games as SteamOwnedGameRaw[] };
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 401 || err.response?.status === 403) {
          throw new AppError(
            502,
            'STEAM_API_FORBIDDEN',
            'Steam API rejected the request. Check that STEAM_API_KEY is valid.'
          );
        }
        if (err.response?.status === 429) {
          throw new AppError(429, 'STEAM_RATE_LIMITED', 'Steam API rate limit reached. Try again later.');
        }
      }
      throw new AppError(
        502,
        'STEAM_API_ERROR',
        'Failed to retrieve Steam library from Steam Web API.'
      );
    }
  }

  async getPlayerAchievements(
    steamId: string,
    appId: string
  ): Promise<{
    achievements: Array<{
      externalId: string;
      name: string;
      description: string | null;
      iconUrl: string | null;
      globalPercentage: number | null;
      unlocked: boolean;
      unlockedAt: string | null;
    }>;
  }> {
    if (!env.STEAM_API_KEY) return { achievements: [] };

    try {
      const [playerRes, schemaRes, globalRes] = await Promise.allSettled([
        this.throttler.schedule(() =>
          axios.get(`${this.baseUrl}/ISteamUserStats/GetPlayerAchievements/v1/`, {
            params: { key: env.STEAM_API_KEY, steamid: steamId, appid: appId, l: 'english' },
            timeout: 8000,
          })
        ),
        this.throttler.schedule(() =>
          axios.get(`${this.baseUrl}/ISteamUserStats/GetSchemaForGame/v2/`, {
            params: { key: env.STEAM_API_KEY, appid: appId, l: 'english' },
            timeout: 8000,
          })
        ),
        this.throttler.schedule(() =>
          axios.get(`${this.baseUrl}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/`, {
            params: { gameid: appId },
            timeout: 8000,
          })
        ),
      ]);

      if (playerRes.status !== 'fulfilled' || !playerRes.value.data?.playerstats?.success) {
        return { achievements: [] };
      }

      const rawAchievements: SteamPlayerAchievementRaw[] =
        playerRes.value.data.playerstats.achievements ?? [];
      const schemaMap = new Map<string, SteamSchemaAchievementRaw>();
      if (schemaRes.status === 'fulfilled') {
        const schemaList: SteamSchemaAchievementRaw[] =
          schemaRes.value.data?.game?.availableGameStats?.achievements ?? [];
        for (const s of schemaList) {
          schemaMap.set(s.name, s);
        }
      }

      const globalMap = new Map<string, number>();
      if (globalRes.status === 'fulfilled') {
        const globalList: Array<{ name: string; percent: number | string }> =
          globalRes.value.data?.achievementpercentages?.achievements ?? [];
        for (const g of globalList) {
          globalMap.set(g.name, Number(Number(g.percent).toFixed(2)));
        }
      }

      return {
        achievements: rawAchievements.map((a) => {
          const schema = schemaMap.get(a.apiname);
          const unlocked = a.achieved === 1;
          return {
            externalId: a.apiname,
            name: a.name || schema?.displayName || a.apiname,
            description: a.description || schema?.description || null,
            iconUrl: unlocked ? schema?.icon ?? null : schema?.icongray ?? schema?.icon ?? null,
            globalPercentage: globalMap.get(a.apiname) ?? null,
            unlocked,
            unlockedAt:
              unlocked && a.unlocktime > 0
                ? new Date(a.unlocktime * 1000).toISOString().slice(0, 19).replace('T', ' ')
                : null,
          };
        }),
      };
    } catch {
      return { achievements: [] };
    }
  }

  async getStoreAppDetails(appId: string): Promise<{
    description?: string;
    coverImage?: string;
    backgroundImage?: string;
    releaseDate?: string | null;
    developers?: string[];
    publishers?: string[];
    genres?: string[];
    metacritic?: number | null;
  } | null> {
    try {
      const res = await this.throttler.schedule(() =>
        axios.get('https://store.steampowered.com/api/appdetails', {
          params: { appids: appId, l: 'english' },
          timeout: 8000,
        })
      );
      const entry = res.data?.[appId];
      if (!entry?.success || !entry.data) return null;
      const d = entry.data;
      const parsedDate = this.parseSteamDate(d.release_date?.date);
      return {
        description: d.short_description || undefined,
        coverImage: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,
        backgroundImage: d.background_raw || d.background || d.header_image || undefined,
        releaseDate: parsedDate,
        developers: Array.isArray(d.developers) ? d.developers : [],
        publishers: Array.isArray(d.publishers) ? d.publishers : [],
        genres: Array.isArray(d.genres)
          ? d.genres.map((g: { description?: string }) => g.description).filter(Boolean)
          : [],
        metacritic: d.metacritic?.score ?? null,
      };
    } catch {
      return null;
    }
  }

  private parseSteamDate(raw?: string): string | null {
    if (!raw) return null;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  }
}
