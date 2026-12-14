import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { protect } from '../middlewares/protect.js';

const router = Router();

router.post('/register', authController.register); // body: { name, email, password, role: PROVIDER | NGO }
router.post('/login', authController.login); // body: { email, password } -> { token }
router.get('/me', protect, authController.getMe); // header: Authorization: Bearer <token>

export default router;
