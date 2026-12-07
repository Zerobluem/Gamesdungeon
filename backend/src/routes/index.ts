import { Router } from 'express';
import { getDb } from '../config/database.js';
import achievementRoutes from './achievement.routes.js';
import analyticsRoutes from './analytics.routes.js';
import authRoutes from './auth.routes.js';
import gameRoutes from './game.routes.js';
import libraryRoutes from './library.routes.js';
import platformRoutes from './platform.routes.js';
import pricingRoutes from './pricing.routes.js';
import userRoutes from './user.routes.js';
import wishlistRoutes from './wishlist.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'GameVault API is operational.',
    data: {
      status: 'ok',
      databaseDriver: getDb().getDriver(),
      timestamp: new Date().toISOString(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/platforms', platformRoutes);
router.use('/games', gameRoutes);
router.use('/library', libraryRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/prices', pricingRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/achievements', achievementRoutes);

export default router;
