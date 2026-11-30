import {
  getAllSpecialists,
  getSpecialistById,
  getSpecialistSchedule,
  createSpecialist,
  updateSpecialist,
  deleteSpecialist,
} from '../services/specialistService.js';

export async function listSpecialists(req, res, next) {
  try {
    const items = await getAllSpecialists(req.query.serviceId);
    res.status(200).json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

export async function getOneSpecialist(req, res, next) {
  try {
    const item = await getSpecialistById(req.params.id);
    res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

export async function getSchedule(req, res, next) {
  try {
    const schedule = await getSpecialistSchedule(req.params.id, req.query.date);
    res.status(200).json({ success: true, data: schedule });
  } catch (err) {
    next(err);
  }
}

export async function createOneSpecialist(req, res, next) {
  try {
    const item = await createSpecialist(req.body || {});
    res.status(201).json({
      success: true,
      message: 'Специалист добавлен',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateOneSpecialist(req, res, next) {
  try {
    const item = await updateSpecialist(req.params.id, req.body || {});
    res.status(200).json({
      success: true,
      message: 'Данные специалиста обновлены',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteOneSpecialist(req, res, next) {
  try {
    await deleteSpecialist(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Специалист удалён',
    });
  } catch (err) {
    next(err);
  }
}