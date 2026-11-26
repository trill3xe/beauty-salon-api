import { Router } from 'express';
import {
  listServices,
  getOneService,
  createOneService,
  updateOneService,
  deleteOneService,
} from '../controllers/serviceController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', listServices);
router.get('/:id', getOneService);

router.post('/', requireAuth, requireRole('ADMIN'), createOneService);
router.patch('/:id', requireAuth, requireRole('ADMIN'), updateOneService);
router.delete('/:id', requireAuth, requireRole('ADMIN'), deleteOneService);

export default router;