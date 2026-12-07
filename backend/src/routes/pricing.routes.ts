import { Router } from 'express';
import { PricingController } from '../controllers/pricing.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();
const controller = new PricingController();

router.use(authMiddleware);
router.get('/collection', controller.getCollectionValuation);
router.get('/deals', controller.getDeals);
router.get('/currency', controller.getCurrency);
router.get('/diagnostics', controller.getDiagnostics);
router.post('/refresh-all', controller.refreshAll);
router.get('/:gameId', controller.getGamePrices);

export default router;
