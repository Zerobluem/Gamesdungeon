import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateProfileSchema, changePasswordSchema } from '../validators/user.validator.js';

const router = Router();
const controller = new UserController();

router.use(authMiddleware);
router.get('/me', controller.getMe);
router.put('/me', validateBody(updateProfileSchema), controller.updateMe);
router.delete('/me', controller.deleteMe);
router.put('/me/password', validateBody(changePasswordSchema), controller.changePassword);
router.get('/me/statistics', controller.getStatistics);

export default router;
