import { Router } from 'express';
import {
  listSpecialists,
  getOneSpecialist,
  getSchedule,
  createOneSpecialist,
  updateOneSpecialist,
  deleteOneSpecialist,
} from '../controllers/specialistController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', listSpecialists);
router.get('/:id/schedule', getSchedule);
router.get('/:id', getOneSpecialist);

router.post('/', requireAuth, requireRole('ADMIN'), createOneSpecialist);
router.patch('/:id', requireAuth, requireRole('ADMIN'), updateOneSpecialist);
router.delete('/:id', requireAuth, requireRole('ADMIN'), deleteOneSpecialist);

export default router;