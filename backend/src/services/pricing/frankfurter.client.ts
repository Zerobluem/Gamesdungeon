import axios from 'axios';
import { env } from '../../config/env.js';

export class FrankfurterClient {
  async getLatestUsdRates(): Promise<Record<string, number>> {
    try {
      const res = await axios.get(`${env.FRANKFURTER_API_BASE_URL}/latest`, {
        params: { base: 'USD' },
        timeout: 8000,
      });
      const rates = res.data?.rates;
      if (!rates || typeof rates !== 'object') return { USD: 1 };
      return { USD: 1, ...(rates as Record<string, number>) };
    } catch {
      return { USD: 1 };
    }
  }

  async getSupportedCurrencies(): Promise<Record<string, string>> {
    try {
      const res = await axios.get(`${env.FRANKFURTER_API_BASE_URL}/currencies`, {
        timeout: 8000,
      });
      return (res.data as Record<string, string>) || { USD: 'United States Dollar' };
    } catch {
      return { USD: 'United States Dollar' };
    }
  }
}
