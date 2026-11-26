import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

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

export async function getAllSpecialists() {
  return prisma.specialist.findMany({
    orderBy: { id: 'asc' },
  });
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
  const specialist = await prisma.specialist.findUnique({ where: { id } });
  if (!specialist) {
    throw ApiError.notFound('Специалист не найден');
  }

  if (!dateString || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    throw ApiError.badRequest('Укажите дату в параметре ?date=YYYY-MM-DD');
  }

  const dayStart = new Date(`${dateString}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateString}T23:59:59.999Z`);
  if (Number.isNaN(dayStart.getTime())) {
    throw ApiError.badRequest('Некорректная дата');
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
  const workStartHour =
    payload.workStartHour !== undefined ? Number(payload.workStartHour) : 9;
  const workEndHour =
    payload.workEndHour !== undefined ? Number(payload.workEndHour) : 19;
  const isActive = payload.isActive !== undefined ? Boolean(payload.isActive) : true;

  const errors = {};
  if (fullName.length < 2) errors.fullName = 'Укажите ФИО специалиста';
  if (specialization.length < 2) errors.specialization = 'Укажите специализацию';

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
    data.bio =
      typeof payload.bio === 'string' && payload.bio.trim() ? payload.bio.trim() : null;
  }

  if (payload.isActive !== undefined) {
    data.isActive = Boolean(payload.isActive);
  }

  const nextStart =
    payload.workStartHour !== undefined ? Number(payload.workStartHour) : existing.workStartHour;
  const nextEnd =
    payload.workEndHour !== undefined ? Number(payload.workEndHour) : existing.workEndHour;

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