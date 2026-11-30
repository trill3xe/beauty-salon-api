import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { specialistCanPerformService } from '../utils/serviceSpecialist.js';
import { collectUnknownFields } from '../utils/validation.js';

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw ApiError.badRequest('Некорректный ID специалиста');
  }
  return id;
}

function validateHours(startHour, endHour) {
  if (
    !Number.isInteger(startHour) ||
    !Number.isInteger(endHour) ||
    startHour < 0 ||
    startHour > 23 ||
    endHour < 1 ||
    endHour > 24 ||
    startHour >= endHour
  ) {
    return 'Некорректные рабочие часы (0..23 для начала и 1..24 для окончания, начало < окончания)';
  }
  return null;
}

function normalizeOptionalImageUrl(value, errors) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    errors.imageUrl = 'Ссылка на фото должна быть строкой';
    return null;
  }

  const imageUrl = value.trim();
  if (!imageUrl) return null;
  if (imageUrl.length > 2048) {
    errors.imageUrl = 'Ссылка на фото не должна превышать 2048 символов';
    return null;
  }

  try {
    const parsedUrl = new URL(imageUrl);
    if (
      !['http:', 'https:'].includes(parsedUrl.protocol) ||
      !parsedUrl.hostname ||
      parsedUrl.username ||
      parsedUrl.password
    ) {
      errors.imageUrl = 'Укажите ссылку на фото с протоколом http или https';
      return null;
    }
  } catch {
    errors.imageUrl = 'Укажите корректную ссылку на фото';
    return null;
  }

  return imageUrl;
}

export async function getAllSpecialists(rawServiceId) {
  if (rawServiceId === undefined) {
    return prisma.specialist.findMany({
      orderBy: { id: 'asc' },
    });
  }

  if (typeof rawServiceId !== 'string' || !/^[1-9]\d*$/.test(rawServiceId)) {
    throw ApiError.badRequest('Некорректный serviceId');
  }

  const service = await prisma.service.findUnique({
    where: { id: Number(rawServiceId) },
  });
  if (!service) {
    throw ApiError.notFound('Услуга не найдена');
  }

  const specialists = await prisma.specialist.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  });

  return specialists.filter((specialist) =>
    specialistCanPerformService(specialist, service)
  );
}

export async function getSpecialistById(rawId) {
  const id = parsePositiveId(rawId);
  const specialist = await prisma.specialist.findUnique({
    where: { id },
    include: {
      appointments: {
        where: {
          status: { in: ['PENDING', 'CONFIRMED'] },
        },
        orderBy: { appointmentDate: 'asc' },
        select: {
          id: true,
          appointmentDate: true,
          endTime: true,
          status: true,
          service: {
            select: { id: true, title: true, durationMinutes: true },
          },
        },
      },
    },
  });

  if (!specialist) {
    throw ApiError.notFound('Специалист не найден');
  }

  return specialist;
}

export async function getSpecialistSchedule(rawId, dateString) {
  const id = parsePositiveId(rawId);
  if (!dateString || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    throw ApiError.badRequest('Укажите дату в параметре ?date=YYYY-MM-DD');
  }

  const dayStart = new Date(`${dateString}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateString}T23:59:59.999Z`);
  if (
    Number.isNaN(dayStart.getTime()) ||
    dayStart.toISOString().slice(0, 10) !== dateString
  ) {
    throw ApiError.badRequest('Некорректная дата');
  }

  const specialist = await prisma.specialist.findUnique({ where: { id } });
  if (!specialist) {
    throw ApiError.notFound('Специалист не найден');
  }

  const busySlots = await prisma.appointment.findMany({
    where: {
      specialistId: id,
      status: { not: 'CANCELLED' },
      appointmentDate: { lte: dayEnd },
      endTime: { gte: dayStart },
    },
    orderBy: { appointmentDate: 'asc' },
    select: {
      id: true,
      appointmentDate: true,
      endTime: true,
      status: true,
    },
  });

  return {
    specialistId: specialist.id,
    fullName: specialist.fullName,
    specialization: specialist.specialization,
    workStartHour: specialist.workStartHour,
    workEndHour: specialist.workEndHour,
    isActive: specialist.isActive,
    date: dateString,
    busySlots,
  };
}

export async function createSpecialist(payload) {
  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  const specialization =
    typeof payload.specialization === 'string' ? payload.specialization.trim() : '';
  const bio =
    typeof payload.bio === 'string' && payload.bio.trim() ? payload.bio.trim() : null;
  const workStartHour = payload.workStartHour !== undefined ? payload.workStartHour : 9;
  const workEndHour = payload.workEndHour !== undefined ? payload.workEndHour : 19;
  const isActive = payload.isActive !== undefined ? payload.isActive : true;

  const errors = {};
  const imageUrl = normalizeOptionalImageUrl(payload.imageUrl, errors);
  collectUnknownFields(
    payload,
    ['fullName', 'specialization', 'bio', 'imageUrl', 'workStartHour', 'workEndHour', 'isActive'],
    errors
  );
  if (fullName.length < 2) errors.fullName = 'Укажите ФИО специалиста';
  if (specialization.length < 2) errors.specialization = 'Укажите специализацию';
  if (payload.bio !== undefined && payload.bio !== null && typeof payload.bio !== 'string') {
    errors.bio = 'Описание должно быть строкой';
  }
  if (typeof isActive !== 'boolean') errors.isActive = 'Поле isActive должно быть boolean';

  const hoursError = validateHours(workStartHour, workEndHour);
  if (hoursError) errors.workingHours = hoursError;

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных специалиста', errors);
  }

  return prisma.specialist.create({
    data: {
      fullName,
      specialization,
      bio,
      imageUrl,
      workStartHour,
      workEndHour,
      isActive,
    },
  });
}

export async function updateSpecialist(rawId, payload) {
  const id = parsePositiveId(rawId);
  const existing = await prisma.specialist.findUnique({ where: { id } });
  if (!existing) {
    throw ApiError.notFound('Специалист не найден');
  }

  const data = {};
  const errors = {};
  collectUnknownFields(
    payload,
    ['fullName', 'specialization', 'bio', 'imageUrl', 'workStartHour', 'workEndHour', 'isActive'],
    errors
  );

  if (payload.imageUrl !== undefined) {
    data.imageUrl = normalizeOptionalImageUrl(payload.imageUrl, errors);
  }

  if (payload.fullName !== undefined) {
    if (typeof payload.fullName !== 'string' || payload.fullName.trim().length < 2) {
      errors.fullName = 'ФИО должно содержать минимум 2 символа';
    } else {
      data.fullName = payload.fullName.trim();
    }
  }

  if (payload.specialization !== undefined) {
    if (
      typeof payload.specialization !== 'string' ||
      payload.specialization.trim().length < 2
    ) {
      errors.specialization = 'Специализация должна содержать минимум 2 символа';
    } else {
      data.specialization = payload.specialization.trim();
    }
  }

  if (payload.bio !== undefined) {
    if (payload.bio !== null && typeof payload.bio !== 'string') {
      errors.bio = 'Описание должно быть строкой';
    } else {
      data.bio =
        typeof payload.bio === 'string' && payload.bio.trim() ? payload.bio.trim() : null;
    }
  }

  if (payload.isActive !== undefined) {
    if (typeof payload.isActive !== 'boolean') {
      errors.isActive = 'Поле isActive должно быть boolean';
    } else {
      data.isActive = payload.isActive;
    }
  }

  const nextStart =
    payload.workStartHour !== undefined ? payload.workStartHour : existing.workStartHour;
  const nextEnd =
    payload.workEndHour !== undefined ? payload.workEndHour : existing.workEndHour;

  if (payload.workStartHour !== undefined || payload.workEndHour !== undefined) {
    const hoursError = validateHours(nextStart, nextEnd);
    if (hoursError) {
      errors.workingHours = hoursError;
    } else {
      data.workStartHour = nextStart;
      data.workEndHour = nextEnd;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации обновления специалиста', errors);
  }

  return prisma.specialist.update({ where: { id }, data });
}

export async function deleteSpecialist(rawId) {
  const id = parsePositiveId(rawId);
  const existing = await prisma.specialist.findUnique({ where: { id } });
  if (!existing) {
    throw ApiError.notFound('Специалист не найден');
  }
  await prisma.specialist.delete({ where: { id } });
}