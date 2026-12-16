import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { protect } from '../middlewares/protect.js';
import { createLoginLimiter } from '../middlewares/loginLimiter.js';

const router = Router();
const loginLimiter = createLoginLimiter(); // one counter store for this server (Day 7)

router.post('/register', authController.register); // body: { name, email, password, role: PROVIDER | NGO } (never ADMIN)
router.post('/login', loginLimiter, authController.login); // body: { email, password } -> { token } + refresh cookie. Too many fails -> 429
router.get('/me', protect, authController.getMe); // header: Authorization: Bearer <token>
router.post('/refresh', authController.refresh); // cookie only -> new { token } + new cookie
router.post('/logout', authController.logout); // cookie only -> 204, this device logged out
router.post('/logout-all', protect, authController.logoutAll); // Bearer token -> 204, every device logged out

export default router;
