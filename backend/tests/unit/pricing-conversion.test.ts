import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, initDatabase } from '../../src/config/database.js';
import { FrankfurterClient } from '../../src/services/pricing/frankfurter.client.js';
import { PricingService } from '../../src/services/pricing/pricing.service.js';

const fakeFrankfurter = {
  getLatestUsdRates: async () => ({ USD: 1, EUR: 0.9 }),
  getSupportedCurrencies: async () => ({ USD: 'United States Dollar', EUR: 'Euro' }),
} as unknown as FrankfurterClient;

function createService(): PricingService {
  return new PricingService(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    fakeFrankfurter
  );
}

describe('currency conversion', () => {
  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('converts USD to a supported currency and falls back cleanly otherwise', async () => {
    const service = createService();

    const eur = await service.getConversionRate('EUR');
    expect(eur.effectiveCurrency).toBe('EUR');
    expect(eur.rate).toBeCloseTo(0.9);
    expect(eur.isEstimate).toBe(true);

    const tnd = await service.getConversionRate('TND');
    expect(tnd.effectiveCurrency).toBe('USD');
    expect(tnd.rate).toBe(1);
    expect(tnd.unavailableReason).toContain('TND');
  });

  it('treats USD as the exact storefront currency', async () => {
    const usd = await createService().getConversionRate('USD');
    expect(usd.isEstimate).toBe(false);
    expect(usd.rate).toBe(1);
  });
});
