import { Router } from 'express';
import { AnalyticsController } from '../controllers/analytics.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();
const controller = new AnalyticsController();

router.use(authMiddleware);
router.get('/overview', controller.overview);
router.get('/playtime', controller.playtime);
router.get('/genres', controller.genres);
router.get('/platforms', controller.platforms);
router.get('/backlog', controller.backlog);
router.get('/value', controller.value);

export default router;
