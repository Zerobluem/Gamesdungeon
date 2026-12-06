import { NextFunction, Request, Response } from 'express';
import { AnalyticsService } from '../services/analytics/analytics.service.js';

export class AnalyticsController {
  constructor(private readonly analyticsService = new AnalyticsService()) {}

  overview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.analyticsService.getOverview(req.user!.id);
      res.json({ success: true, message: 'Overview analytics retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  playtime = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.analyticsService.getPlaytimeAnalytics(req.user!.id);
      res.json({ success: true, message: 'Playtime analytics retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  genres = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.analyticsService.getGenreAnalytics(req.user!.id);
      res.json({ success: true, message: 'Genre analytics retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  platforms = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.analyticsService.getPlatformAnalytics(req.user!.id);
      res.json({ success: true, message: 'Platform analytics retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  backlog = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.analyticsService.getBacklogAnalytics(req.user!.id);
      res.json({ success: true, message: 'Backlog analytics retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  value = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const currency = typeof req.query.currency === 'string' ? req.query.currency : undefined;
      const data = await this.analyticsService.getValueAnalytics(req.user!.id, currency);
      res.json({ success: true, message: 'Collection value analytics retrieved.', data });
    } catch (err) {
      next(err);
    }
  };
}
