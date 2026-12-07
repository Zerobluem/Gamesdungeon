import { NextFunction, Request, Response } from 'express';
import { AchievementService } from '../services/achievements/achievement.service.js';

export class AchievementController {
  constructor(private readonly achievementService = new AchievementService()) {}

  overview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.achievementService.getOverview(req.user!.id);
      res.json({ success: true, message: 'Achievement overview retrieved.', data });
    } catch (err) {
      next(err);
    }
  };
}
