import { describe, expect, it } from 'vitest';
import { SteamService } from '../../src/services/platforms/steam/steam.service.js';

describe('SteamService normalizer', () => {
  it('normalizes Steam GetOwnedGames payload to canonical GameImport', () => {
    const service = new SteamService();
    const result = service.normalizeEntry({
      appid: 1091500,
      name: 'Cyberpunk 2077',
      playtime_forever: 1420,
      playtime_2weeks: 95,
      img_icon_url: 'abc123',
    });

    expect(result).toMatchObject({
      externalId: '1091500',
      title: 'Cyberpunk 2077',
      platform: 'steam',
      playtimeMinutes: 1420,
      recentPlaytimeMinutes: 95,
      ownershipType: 'purchased',
    });
    expect(result.storeUrl).toBe('https://store.steampowered.com/app/1091500/');
  });
});
