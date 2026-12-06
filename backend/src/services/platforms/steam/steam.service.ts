import { GameImport, PlatformAdapter } from '../../../types/game-import.types.js';
import { SteamOwnedGameRaw } from './steam-api.client.js';

export class SteamService implements PlatformAdapter {
  readonly platformSlug = 'steam' as const;

  normalizeEntry(raw: unknown): GameImport {
    const item = raw as SteamOwnedGameRaw;
    const appId = String(item.appid);
    const title = (item.name || `Steam App ${appId}`).trim();
    const iconUrl = item.img_icon_url
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${item.img_icon_url}.jpg`
      : null;

    return {
      externalId: appId,
      title,
      platform: 'steam',
      playtimeMinutes: typeof item.playtime_forever === 'number' ? item.playtime_forever : 0,
      recentPlaytimeMinutes: typeof item.playtime_2weeks === 'number' ? item.playtime_2weeks : 0,
      iconUrl,
      coverImage: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,
      storeUrl: `https://store.steampowered.com/app/${appId}/`,
      ownershipType: 'purchased',
      installationStatus: 'unknown',
      metadata: {
        headerImage: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
        rtimeLastPlayed: item.rtime_last_played ?? null,
      },
    };
  }
}
