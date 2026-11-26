import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

const APPOINTMENT_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
    },
  },
  specialist: {
    select: {
      id: true,
      fullName: true,
      specialization: true,
      workStartHour: true,
      workEndHour: true,
    },
  },
  service: {
    select: {
      id: true,
      title: true,
      price: true,
      durationMinutes: true,
      category: true,
    },
  },
};

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw ApiError.badRequest('Некорректный ID записи');
  }
  return id;
}

function validateWithinWorkingHours(startDate, endDate, specialist) {
  const startHour = startDate.getHours() + startDate.getMinutes() / 60;
  const endHour = endDate.getHours() + endDate.getMinutes() / 60;

  if (startHour < specialist.workStartHour || endHour > specialist.workEndHour) {
    throw ApiError.badRequest(
      `Время записи должно быть в рамках рабочих часов специалиста (${specialist.workStartHour}:00 - ${specialist.workEndHour}:00)`
    );
  }
}

async function checkSlotConflict(specialistId, startDate, endDate, excludeAppointmentId = null) {
  const where = {
    specialistId,
    status: { not: 'CANCELLED' },
    appointmentDate: { lt: endDate },
    endTime: { gt: startDate },
  };

  if (excludeAppointmentId) {
    where.id = { not: excludeAppointmentId };
  }

  const conflict = await prisma.appointment.findFirst({
    where,
    select: { id: true, appointmentDate: true, endTime: true },
  });

  if (conflict) {
    throw ApiError.conflict('Выбранное время у специалиста уже занято');
  }
}

export async function getAllAppointments(currentUser, query = {}) {
  const where = {};

  if (currentUser.role !== 'ADMIN') {
    where.userId = currentUser.id;
  } else if (query.userId !== undefined) {
    const uid = Number(query.userId);
    if (Number.isInteger(uid) && uid > 0) {
      where.userId = uid;
    }
  }

  if (query.status && ALLOWED_STATUSES.includes(String(query.status).toUpperCase())) {
    where.status = String(query.status).toUpperCase();
  }

  if (query.specialistId !== undefined) {
    const sid = Number(query.specialistId);
    if (Number.isInteger(sid) && sid > 0) {
      where.specialistId = sid;
    }
  }

  return prisma.appointment.findMany({
    where,
    include: APPOINTMENT_INCLUDE,
    orderBy: { appointmentDate: 'asc' },
  });
}

export async function getAppointmentById(rawId, currentUser) {
  const id = parsePositiveId(rawId);

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: APPOINTMENT_INCLUDE,
  });

  if (!appointment) {
    throw ApiError.notFound('Запись не найдена');
  }

  if (currentUser.role !== 'ADMIN' && appointment.userId !== currentUser.id) {
    throw ApiError.forbidden('Нет доступа к чужой записи');
  }

  return appointment;
}

export async function createAppointment(payload, currentUser) {
  const specialistId = Number(payload.specialistId);
  const serviceId = Number(payload.serviceId);
  const startDate = new Date(payload.appointmentDate);
  const notes =
    typeof payload.notes === 'string' && payload.notes.trim() ? payload.notes.trim() : null;

  const errors = {};
  if (!Number.isInteger(specialistId) || specialistId <= 0) {
    errors.specialistId = 'Укажите корректный specialistId';
  }
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    errors.serviceId = 'Укажите корректный serviceId';
  }
  if (!payload.appointmentDate || Number.isNaN(startDate.getTime())) {
    errors.appointmentDate = 'Укажите корректную дату и время записи (ISO-строка)';
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных записи', errors);
  }

  const [specialist, service] = await Promise.all([
    prisma.specialist.findUnique({ where: { id: specialistId } }),
    prisma.service.findUnique({ where: { id: serviceId } }),
  ]);

  if (!specialist) {
    throw ApiError.notFound('Специалист не найден');
  }
  if (!specialist.isActive) {
    throw ApiError.badRequest('Специалист временно не принимает записи');
  }
  if (!service) {
    throw ApiError.notFound('Услуга не найдена');
  }

  const endDate = new Date(startDate.getTime() + service.durationMinutes * 60000);
  validateWithinWorkingHours(startDate, endDate, specialist);
  await checkSlotConflict(specialistId, startDate, endDate);

  return prisma.appointment.create({
    data: {
      userId: currentUser.id,
      specialistId,
      serviceId,
      appointmentDate: startDate,
      endTime: endDate,
      status: 'PENDING',
      notes,
    },
    include: APPOINTMENT_INCLUDE,
  });
}

export async function updateAppointment(rawId, payload, currentUser) {
  const id = parsePositiveId(rawId);

  const existing = await prisma.appointment.findUnique({
    where: { id },
    include: { service: true, specialist: true },
  });

  if (!existing) {
    throw ApiError.notFound('Запись не найдена');
  }

  const isAdmin = currentUser.role === 'ADMIN';
  const isOwner = existing.userId === currentUser.id;

  if (!isAdmin && !isOwner) {
    throw ApiError.forbidden('Вы не можете изменять чужую запись');
  }

  if (!isAdmin) {
    const attemptedOtherFields =
      payload.appointmentDate !== undefined ||
      payload.specialistId !== undefined ||
      payload.serviceId !== undefined ||
      payload.notes !== undefined;

    if (attemptedOtherFields || payload.status !== 'CANCELLED') {
      throw ApiError.forbidden(
        'Клиент может только перевести свою запись в статус CANCELLED'
      );
    }

    return prisma.appointment.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: APPOINTMENT_INCLUDE,
    });
  }

  const data = {};
  if (payload.status !== undefined) {
    const nextStatus = String(payload.status).toUpperCase();
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      throw ApiError.badRequest('Недопустимый статус записи');
    }
    data.status = nextStatus;
  }

  if (payload.notes !== undefined) {
    data.notes =
      typeof payload.notes === 'string' && payload.notes.trim() ? payload.notes.trim() : null;
  }

  if (payload.appointmentDate !== undefined) {
    const nextStart = new Date(payload.appointmentDate);
    if (Number.isNaN(nextStart.getTime())) {
      throw ApiError.badRequest('Некорректный формат appointmentDate');
    }
    const nextEnd = new Date(nextStart.getTime() + existing.service.durationMinutes * 60000);
    validateWithinWorkingHours(nextStart, nextEnd, existing.specialist);
    await checkSlotConflict(existing.specialistId, nextStart, nextEnd, existing.id);

    data.appointmentDate = nextStart;
    data.endTime = nextEnd;
  }

  return prisma.appointment.update({
    where: { id },
    data,
    include: APPOINTMENT_INCLUDE,
  });
}

export async function deleteAppointment(rawId, currentUser) {
  const id = parsePositiveId(rawId);
  const existing = await prisma.appointment.findUnique({ where: { id } });

  if (!existing) {
    throw ApiError.notFound('Запись не найдена');
  }

  if (currentUser.role !== 'ADMIN' && existing.userId !== currentUser.id) {
    throw ApiError.forbidden('Вы не можете удалить чужую запись');
  }

  await prisma.appointment.delete({ where: { id } });
}