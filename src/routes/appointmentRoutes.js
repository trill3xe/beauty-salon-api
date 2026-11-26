import { Router } from 'express';
import {
  listAppointments,
  getOneAppointment,
  createOneAppointment,
  updateOneAppointment,
  deleteOneAppointment,
} from '../controllers/appointmentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listAppointments);
router.get('/:id', getOneAppointment);
router.post('/', createOneAppointment);
router.patch('/:id', updateOneAppointment);
router.delete('/:id', deleteOneAppointment);

export default router;