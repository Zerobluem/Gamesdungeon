import { Router } from 'express';
import { AchievementController } from '../controllers/achievement.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();
const controller = new AchievementController();

router.use(authMiddleware);
router.get('/', controller.overview);

export default router;
