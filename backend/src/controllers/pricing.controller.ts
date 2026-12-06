import { NextFunction, Request, Response } from 'express';
import { PricingService } from '../services/pricing/pricing.service.js';

export class PricingController {
  constructor(private readonly pricingService = new PricingService()) {}

  getGamePrices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const currency = typeof req.query.currency === 'string' ? req.query.currency : 'USD';
      const refresh = req.query.refresh === 'true';
      const data = await this.pricingService.getGamePrices(String(req.params.gameId), currency, refresh);
      res.json({ success: true, message: 'Game pricing retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  getCollectionValuation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const currency = typeof req.query.currency === 'string' ? req.query.currency : undefined;
      const data = await this.pricingService.getCollectionValuation(req.user!.id, currency);
      res.json({ success: true, message: 'Estimated collection valuation retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  getDeals = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.pricingService.getDealsForUser(req.user!.id);
      res.json({ success: true, message: 'Deals retrieved.', data: { deals: data } });
    } catch (err) {
      next(err);
    }
  };

  getCurrency = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const to = typeof req.query.to === 'string' ? req.query.to : 'USD';
      const [conversion, supported] = await Promise.all([
        this.pricingService.getConversionRate(to),
        this.pricingService.getSupportedCurrencies(),
      ]);
      res.json({
        success: true,
        message: 'Currency conversion info retrieved.',
        data: { conversion, supportedCurrencies: supported },
      });
    } catch (err) {
      next(err);
    }
  };
}
