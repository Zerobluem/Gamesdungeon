import { Router } from 'express';
import { GameController } from '../controllers/game.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateGameMetadataSchema } from '../validators/game.validator.js';

const router = Router();
const controller = new GameController();

router.use(authMiddleware);
router.get('/', controller.list);
router.get('/search', controller.search);
router.get('/:id', controller.getById);
router.put('/:id', validateBody(updateGameMetadataSchema), controller.updateMetadata);
router.get('/:id/platforms', controller.getPlatforms);
router.get('/:id/prices', controller.getPrices);

export default router;
