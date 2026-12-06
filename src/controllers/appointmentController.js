import {
  getAllAppointments,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  deleteAppointment,
} from '../services/appointmentService.js';

export async function listAppointments(req, res, next) {
  try {
    const result = await getAllAppointments(req.user, req.query);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function getOneAppointment(req, res, next) {
  try {
    const item = await getAppointmentById(req.params.id, req.user);
    res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

export async function createOneAppointment(req, res, next) {
  try {
    const item = await createAppointment(req.body || {}, req.user);
    res.status(201).json({
      success: true,
      message: 'Запись создана',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateOneAppointment(req, res, next) {
  try {
    const item = await updateAppointment(req.params.id, req.body || {}, req.user);
    res.status(200).json({
      success: true,
      message: 'Запись обновлена',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteOneAppointment(req, res, next) {
  try {
    await deleteAppointment(req.params.id, req.user);
    res.status(200).json({
      success: true,
      message: 'Запись удалена',
    });
  } catch (err) {
    next(err);
  }
}