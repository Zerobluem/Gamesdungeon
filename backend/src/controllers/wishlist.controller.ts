import { NextFunction, Request, Response } from 'express';
import { WishlistService } from '../services/wishlist/wishlist.service.js';

export class WishlistController {
  constructor(private readonly wishlistService = new WishlistService()) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.wishlistService.getWishlist(req.user!.id);
      res.json({ success: true, message: 'Wishlist retrieved.', data });
    } catch (err) {
      next(err);
    }
  };

  add = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const item = await this.wishlistService.addToWishlist(req.user!.id, req.body);
      res.status(201).json({ success: true, message: 'Added to wishlist.', data: { item } });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const item = await this.wishlistService.updateWishlistItem(
        req.user!.id,
        String(req.params.gameId),
        req.body
      );
      res.json({ success: true, message: 'Wishlist item updated.', data: { item } });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.wishlistService.removeWishlistItem(req.user!.id, String(req.params.gameId));
      res.json({ success: true, message: 'Removed from wishlist.', data: null });
    } catch (err) {
      next(err);
    }
  };
}
