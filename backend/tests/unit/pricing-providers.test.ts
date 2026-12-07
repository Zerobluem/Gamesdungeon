import { describe, expect, it } from 'vitest';
import { CheapSharkClient } from '../../src/services/pricing/cheapshark.client.js';
import { CheapSharkProvider } from '../../src/services/pricing/engine/providers/cheapshark.provider.js';
import { EgdataProvider } from '../../src/services/pricing/engine/providers/egdata.provider.js';
import { ItadProvider } from '../../src/services/pricing/engine/providers/itad.provider.js';
import { PricingGame } from '../../src/services/pricing/engine/types.js';

const game: PricingGame = {
  id: 'game-1',
  title: 'Cyberpunk 2077',
  normalizedTitle: 'cyberpunk 2077',
  editionTag: null,
  externalIds: [],
};

describe('EGDATA provider', () => {
  it('maps a confident offer search hit to a price quote', async () => {
    const provider = new EgdataProvider(
      async () => ({
        data: {
          offers: [
            {
              id: 'offer-1',
              title: 'Cyberpunk 2077',
              url: 'https://store.epicgames.com/cyberpunk-2077',
              price: {
                offerId: 'offer-1',
                region: 'US',
                price: {
                  currencyCode: 'USD',
                  originalPrice: 59.99,
                  discountPrice: 29.99,
                  discount: 50,
                },
                updatedAt: '2026-01-01T00:00:00Z',
              },
            },
          ],
        },
      }),
      'https://api.egdata.test',
      0.8
    );

    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('ok');
    expect(result.quotes).toHaveLength(1);
    expect(result.quotes[0]).toMatchObject({
      provider: 'egdata',
      store: 'Epic Games Store',
      currentPrice: 29.99,
      originalPrice: 59.99,
      currency: 'USD',
      status: 'available',
    });
    expect(result.quotes[0].confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('never accepts a low-confidence candidate', async () => {
    const provider = new EgdataProvider(
      async () => ({
        data: { offers: [{ id: 'x', title: 'Completely Different Game', price: null }] },
      }),
      'https://api.egdata.test',
      0.8
    );

    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('needs_review');
    expect(result.quotes).toHaveLength(0);
    expect(result.candidateTitle).toBe('Completely Different Game');
  });

  it('reports provider errors instead of swallowing them', async () => {
    const provider = new EgdataProvider(
      async () => {
        throw new Error('network down');
      },
      'https://api.egdata.test',
      0.8
    );

    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('error');
    expect(result.message).toContain('network down');
  });
});

describe('IsThereAnyDeal provider', () => {
  it('is not configured without an API key', async () => {
    const provider = new ItadProvider(async () => ({ data: [] }), async () => ({ data: [] }), '', 'https://itad.test', 0.8);
    expect(provider.isConfigured()).toBe(false);
    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('not_configured');
  });

  it('resolves a game and maps storefront deals with confidence', async () => {
    const provider = new ItadProvider(
      async () => ({ data: [{ id: 'itad-game-1', title: 'Cyberpunk 2077', type: 'game' }] }),
      async () => ({
        data: [
          {
            id: 'itad-game-1',
            deals: [
              {
                shop: { id: 61, name: 'Steam' },
                price: { amount: 29.99, currency: 'USD' },
                regular: { amount: 59.99, currency: 'USD' },
                cut: 50,
                url: 'https://itad.link/deal',
              },
            ],
          },
        ],
      }),
      'test-key',
      'https://itad.test',
      0.8
    );

    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('ok');
    expect(result.quotes[0]).toMatchObject({
      provider: 'itad',
      store: 'Steam',
      currentPrice: 29.99,
      discountPercentage: 50,
    });
    expect(result.quotes[0].confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('records an unavailable price when the game matches but has no deals', async () => {
    const provider = new ItadProvider(
      async () => ({ data: [{ id: 'itad-game-1', title: 'Cyberpunk 2077' }] }),
      async () => ({ data: [{ id: 'itad-game-1', deals: [] }] }),
      'test-key',
      'https://itad.test',
      0.8
    );

    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('ok');
    expect(result.quotes[0].status).toBe('unavailable');
    expect(result.quotes[0].currentPrice).toBe(0);
  });
});

describe('CheapShark provider', () => {
  it('marks ambiguous title matches for review', async () => {
    const fakeClient = {
      findDealsByTitle: async () => [
        {
          title: 'Cyberpunk 2077 Phantom Liberty',
          store: 'Steam',
          currentPrice: 19.99,
          originalPrice: 29.99,
          discountPercentage: 33,
          priceUrl: 'https://cheapshark.test/deal',
        },
      ],
    } as unknown as CheapSharkClient;

    const provider = new CheapSharkProvider(fakeClient, 0.8);
    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('needs_review');
    expect(result.quotes).toHaveLength(0);
  });

  it('returns quotes for confident matches', async () => {
    const fakeClient = {
      findDealsByTitle: async () => [
        {
          title: 'Cyberpunk 2077',
          store: 'Steam',
          currentPrice: 29.99,
          originalPrice: 59.99,
          discountPercentage: 50,
          priceUrl: 'https://cheapshark.test/deal',
        },
      ],
    } as unknown as CheapSharkClient;

    const provider = new CheapSharkProvider(fakeClient, 0.8);
    const result = await provider.lookup(game, 'US');
    expect(result.status).toBe('ok');
    expect(result.quotes).toHaveLength(1);
    expect(result.quotes[0].provider).toBe('cheapshark');
  });

  it('prefers a confident match over a cheaper wrong title in the same store', async () => {
    const hades = {
      id: 'hades-1',
      title: 'Hades',
      normalizedTitle: 'hades',
      editionTag: null,
      externalIds: [],
    };
    const fakeClient = {
      findDealsByTitle: async () => [
        {
          title: 'The Road to Hades',
          store: 'Steam',
          currentPrice: 0.99,
          originalPrice: 0.99,
          discountPercentage: 0,
          priceUrl: '',
        },
        {
          title: 'Hades',
          store: 'Steam',
          currentPrice: 24.99,
          originalPrice: 24.99,
          discountPercentage: 0,
          priceUrl: '',
        },
      ],
    } as unknown as CheapSharkClient;

    const provider = new CheapSharkProvider(fakeClient, 0.8);
    const result = await provider.lookup(hades, 'US');
    expect(result.status).toBe('ok');
    expect(result.quotes).toHaveLength(1);
    expect(result.quotes[0].currentPrice).toBe(24.99);
  });
});
