import { Router } from 'express';
import { WishlistController } from '../controllers/wishlist.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { addWishlistSchema, updateWishlistSchema } from '../validators/wishlist.validator.js';

const router = Router();
const controller = new WishlistController();

router.use(authMiddleware);
router.get('/', controller.list);
router.post('/', validateBody(addWishlistSchema), controller.add);
router.put('/:gameId', validateBody(updateWishlistSchema), controller.update);
router.delete('/:gameId', controller.remove);

export default router;
