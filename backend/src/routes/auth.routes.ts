import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rate-limit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

const router = Router();
const controller = new AuthController();

router.post('/register', authRateLimiter, validateBody(registerSchema), controller.register);
router.post('/login', authRateLimiter, validateBody(loginSchema), controller.login);
router.post('/logout', authMiddleware, controller.logout);
router.get('/me', authMiddleware, controller.me);

router.get('/steam', authMiddleware, controller.initSteamOpenId);
router.get(['/steam/callback', '/steam/callback/'], controller.steamOpenIdCallback);

export default router;
