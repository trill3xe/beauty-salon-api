import { Router } from 'express';
import {
  getMyProfile,
  updateMyProfile,
  changeMyProfileEmail,
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/me', getMyProfile);
router.patch('/me', updateMyProfile);
router.patch('/me/email', changeMyProfileEmail);

export default router;
