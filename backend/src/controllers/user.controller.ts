import { NextFunction, Request, Response } from 'express';
import { UserService } from '../services/users/user.service.js';
import { clearSessionCookies } from '../utils/session-cookies.js';

export class UserController {
  constructor(private readonly userService = new UserService()) {}

  getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.userService.getProfile(req.user!.id);
      res.json({ success: true, message: 'Profile retrieved.', data: { user } });
    } catch (err) {
      next(err);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.userService.updateProfile(req.user!.id, req.body);
      res.json({ success: true, message: 'Profile updated successfully.', data: { user } });
    } catch (err) {
      next(err);
    }
  };

  deleteMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.userService.deleteAccount(req.user!.id);
      clearSessionCookies(res);
      res.json({ success: true, message: 'Account deleted permanently.', data: null });
    } catch (err) {
      next(err);
    }
  };

  getStatistics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await this.userService.getStatistics(req.user!.id);
      res.json({ success: true, message: 'User statistics retrieved.', data: stats });
    } catch (err) {
      next(err);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.userService.changePassword(req.user!.id, req.sessionId, req.body);
      res.json({ success: true, message: 'Password updated successfully.', data: null });
    } catch (err) {
      next(err);
    }
  };
}
