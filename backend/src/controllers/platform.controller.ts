import { NextFunction, Request, Response } from 'express';
import { PlatformIntegrationService } from '../services/platforms/platform-integration.service.js';

export class PlatformController {
  constructor(private readonly platformService = new PlatformIntegrationService()) {}

  getPlatforms = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.platformService.getPlatformStatuses(req.user!.id);
      res.json({ success: true, message: 'Platforms retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  syncSteam = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.platformService.syncSteamLibrary(req.user!.id);
      res.json({
        success: true,
        message:
          data.status === 'partial'
            ? data.warning || 'Steam sync completed with privacy notice.'
            : 'Steam library synchronized successfully.',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  disconnectSteam = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.platformService.disconnectSteam(req.user!.id);
      res.json({ success: true, message: 'Steam account disconnected.', data: null });
    } catch (err) {
      next(err);
    }
  };
}
