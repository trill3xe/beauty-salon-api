import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw ApiError.badRequest('Некорректный ID услуги');
  }
  return id;
}

export async function getAllServices(category) {
  const where = {};
  if (typeof category === 'string' && category.trim()) {
    where.category = category.trim();
  }
  return prisma.service.findMany({
    where,
    orderBy: { id: 'asc' },
  });
}

export async function getServiceById(rawId) {
  const id = parsePositiveId(rawId);
  const service = await prisma.service.findUnique({
    where: { id },
    include: {
      _count: { select: { appointments: true } },
    },
  });
  if (!service) {
    throw ApiError.notFound('Услуга не найдена');
  }
  return service;
}

export async function createService(payload) {
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const category = typeof payload.category === 'string' ? payload.category.trim() : '';
  const description =
    typeof payload.description === 'string' && payload.description.trim()
      ? payload.description.trim()
      : null;
  const price = Number(payload.price);
  const durationMinutes = Number(payload.durationMinutes);

  const errors = {};
  if (title.length < 2) errors.title = 'Укажите название услуги (минимум 2 символа)';
  if (category.length < 2) errors.category = 'Укажите категорию услуги';
  if (!Number.isInteger(price) || price <= 0) {
    errors.price = 'Цена должна быть положительным целым числом';
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    errors.durationMinutes = 'Длительность должна быть положительным числом минут';
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных услуги', errors);
  }

  return prisma.service.create({
    data: { title, description, price, durationMinutes, category },
  });
}

export async function updateService(rawId, payload) {
  const id = parsePositiveId(rawId);
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    throw ApiError.notFound('Услуга не найдена');
  }

  const data = {};
  const errors = {};

  if (payload.title !== undefined) {
    if (typeof payload.title !== 'string' || payload.title.trim().length < 2) {
      errors.title = 'Название должно содержать минимум 2 символа';
    } else {
      data.title = payload.title.trim();
    }
  }

  if (payload.category !== undefined) {
    if (typeof payload.category !== 'string' || payload.category.trim().length < 2) {
      errors.category = 'Категория должна содержать минимум 2 символа';
    } else {
      data.category = payload.category.trim();
    }
  }

  if (payload.description !== undefined) {
    data.description =
      typeof payload.description === 'string' && payload.description.trim()
        ? payload.description.trim()
        : null;
  }

  if (payload.price !== undefined) {
    const price = Number(payload.price);
    if (!Number.isInteger(price) || price <= 0) {
      errors.price = 'Цена должна быть положительным целым числом';
    } else {
      data.price = price;
    }
  }

  if (payload.durationMinutes !== undefined) {
    const duration = Number(payload.durationMinutes);
    if (!Number.isInteger(duration) || duration <= 0) {
      errors.durationMinutes = 'Длительность должна быть положительным числом минут';
    } else {
      data.durationMinutes = duration;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации обновления услуги', errors);
  }

  return prisma.service.update({ where: { id }, data });
}

export async function deleteService(rawId) {
  const id = parsePositiveId(rawId);
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    throw ApiError.notFound('Услуга не найдена');
  }

  const appointmentsCount = await prisma.appointment.count({
    where: { serviceId: id },
  });
  if (appointmentsCount > 0) {
    throw ApiError.conflict(
      'Нельзя удалить услугу, по которой уже есть записи клиентов'
    );
  }

  await prisma.service.delete({ where: { id } });
}