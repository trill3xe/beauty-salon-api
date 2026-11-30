import {
  getAllServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
} from '../services/serviceService.js';

export async function listServices(req, res, next) {
  try {
    const items = await getAllServices(req.query.category, req.query.specialistId);
    res.status(200).json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

export async function getOneService(req, res, next) {
  try {
    const item = await getServiceById(req.params.id);
    res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

export async function createOneService(req, res, next) {
  try {
    const item = await createService(req.body || {});
    res.status(201).json({
      success: true,
      message: 'Услуга создана',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateOneService(req, res, next) {
  try {
    const item = await updateService(req.params.id, req.body || {});
    res.status(200).json({
      success: true,
      message: 'Услуга обновлена',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteOneService(req, res, next) {
  try {
    await deleteService(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Услуга удалена',
    });
  } catch (err) {
    next(err);
  }
}