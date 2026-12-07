import { NextFunction, Request, Response } from 'express';
import { GameCatalogService } from '../services/games/game-catalog.service.js';
import { PricingService } from '../services/pricing/pricing.service.js';

export class GameController {
  constructor(
    private readonly catalogService = new GameCatalogService(),
    private readonly pricingService = new PricingService()
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.catalogService.listGames({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        genre: typeof req.query.genre === 'string' ? req.query.genre : undefined,
        page: Number(req.query.page || 1),
        pageSize: Number(req.query.pageSize || 24),
      });
      res.json({ success: true, message: 'Catalog games retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  search = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const data = await this.catalogService.searchCatalogAndExternal(q);
      res.json({ success: true, message: 'Game search completed.', data });
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.catalogService.getGameDetailsForUser(req.user!.id, String(req.params.id));
      res.json({ success: true, message: 'Game details retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  updateMetadata = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const game = await this.catalogService.updateGameMetadataManually(
        req.user!.id,
        String(req.params.id),
        req.body
      );
      res.json({ success: true, message: 'Game metadata updated.', data: { game } });
    } catch (err) {
      next(err);
    }
  };

  getPlatforms = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const platforms = await this.catalogService.getPlatformsForGame(String(req.params.id));
      res.json({ success: true, message: 'Game platforms retrieved.', data: { platforms } });
    } catch (err) {
      next(err);
    }
  };

  getPrices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const currency = typeof req.query.currency === 'string' ? req.query.currency : 'USD';
      const refresh = req.query.refresh === 'true';
      const data = await this.pricingService.getGamePrices(String(req.params.id), currency, refresh);
      res.json({ success: true, message: 'Game prices retrieved.', data });
    } catch (err) {
      next(err);
    }
  };
}
