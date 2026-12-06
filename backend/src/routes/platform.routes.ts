import { Router } from 'express';
import { PlatformController } from '../controllers/platform.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();
const controller = new PlatformController();

router.use(authMiddleware);
router.get('/', controller.getPlatforms);
router.post('/steam/sync', controller.syncSteam);
router.delete('/steam', controller.disconnectSteam);

export default router;
