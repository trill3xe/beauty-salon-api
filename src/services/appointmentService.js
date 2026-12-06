import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { specialistCanPerformService } from '../utils/serviceSpecialist.js';
import { collectUnknownFields, isIsoDateTime } from '../utils/validation.js';

const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
const BOOKING_WINDOW_DAYS = 7;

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

function validateBookingStart(startDate) {
  const now = new Date();
  if (startDate <= now) {
    throw ApiError.badRequest('Нельзя записаться на прошедшее время');
  }

  if (
    startDate.getMinutes() % 30 !== 0 ||
    startDate.getSeconds() !== 0 ||
    startDate.getMilliseconds() !== 0
  ) {
    throw ApiError.badRequest('Выберите время с шагом 30 минут');
  }

  const firstBookableDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lastBookableDate = new Date(firstBookableDate);
  lastBookableDate.setDate(lastBookableDate.getDate() + BOOKING_WINDOW_DAYS - 1);
  lastBookableDate.setHours(23, 59, 59, 999);
  if (startDate > lastBookableDate) {
    throw ApiError.badRequest(
      `Запись доступна только на ближайшие ${BOOKING_WINDOW_DAYS} календарных дней`
    );
  }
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

export async function updateAppointmentStatuses() {
  const now = new Date();
  return prisma.$transaction([
    prisma.appointment.updateMany({
      where: { status: 'PENDING' },
      data: { status: 'CONFIRMED' },
    }),
    prisma.appointment.updateMany({
      where: {
        status: 'CONFIRMED',
        endTime: { lte: now },
      },
      data: { status: 'COMPLETED' },
    }),
  ]);
}

export async function getAllAppointments(currentUser, query = {}) {
  const where = {};

  const errors = {};
  if (
    query.userId !== undefined &&
    (typeof query.userId !== 'string' || !/^[1-9]\d*$/.test(query.userId))
  ) {
    errors.userId = 'userId должен быть положительным целым числом';
  }
  if (
    query.specialistId !== undefined &&
    (typeof query.specialistId !== 'string' || !/^[1-9]\d*$/.test(query.specialistId))
  ) {
    errors.specialistId = 'specialistId должен быть положительным целым числом';
  }
  if (
    query.status !== undefined &&
    (typeof query.status !== 'string' ||
      !ALLOWED_STATUSES.includes(query.status.toUpperCase()))
  ) {
    errors.status = `status должен быть одним из: ${ALLOWED_STATUSES.join(', ')}`;
  }
  if (
    query.serviceId !== undefined &&
    (typeof query.serviceId !== 'string' || !/^[1-9]\d*$/.test(query.serviceId))
  ) {
    errors.serviceId = 'serviceId должен быть положительным целым числом';
  }
  if (
    query.category !== undefined &&
    !['all', 'active', 'completed', 'cancelled'].includes(query.category)
  ) {
    errors.category = 'category должен быть одним из: all, active, completed, cancelled';
  }

  const isAdmin = currentUser.role === 'ADMIN';
  const shouldPaginate = isAdmin && (query.page !== undefined || query.limit !== undefined);
  const page =
    query.page === undefined
      ? 1
      : typeof query.page === 'string' && /^[1-9]\d*$/.test(query.page)
        ? Number(query.page)
        : NaN;
  const limit =
    query.limit === undefined
      ? 20
      : typeof query.limit === 'string' && /^[1-9]\d*$/.test(query.limit)
        ? Number(query.limit)
        : NaN;
  if (shouldPaginate && !Number.isSafeInteger(page)) {
    errors.page = 'page должен быть положительным целым числом';
  }
  if (shouldPaginate && (!Number.isSafeInteger(limit) || limit > 100)) {
    errors.limit = 'limit должен быть целым числом от 1 до 100';
  }
  if (
    query.search !== undefined &&
    (typeof query.search !== 'string' || query.search.length > 100)
  ) {
    errors.search = 'search должен быть строкой не длиннее 100 символов';
  }
  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Некорректные параметры фильтрации записей', errors);
  }

  if (!isAdmin) {
    where.userId = currentUser.id;
  } else if (query.userId !== undefined) {
    where.userId = Number(query.userId);
  }

  if (query.category === 'active') {
    where.status = { in: ['PENDING', 'CONFIRMED'] };
  } else if (query.category === 'completed') {
    where.status = 'COMPLETED';
  } else if (query.category === 'cancelled') {
    where.status = 'CANCELLED';
  } else if (query.status !== undefined) {
    where.status = query.status.toUpperCase();
  }

  if (query.specialistId !== undefined) {
    where.specialistId = Number(query.specialistId);
  }
  if (query.serviceId !== undefined) {
    where.serviceId = Number(query.serviceId);
  }

  if (isAdmin && typeof query.search === 'string' && query.search.trim()) {
    const search = query.search.trim();
    where.user = {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ],
    };
  }

  await updateAppointmentStatuses();

  const findManyOptions = {
    where,
    include: APPOINTMENT_INCLUDE,
    orderBy: { appointmentDate: 'asc' },
  };

  if (!shouldPaginate) {
    return prisma.appointment.findMany(findManyOptions);
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    prisma.appointment.findMany({ ...findManyOptions, skip, take: limit }),
    prisma.appointment.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}

export async function getAppointmentById(rawId, currentUser) {
  const id = parsePositiveId(rawId);

  await updateAppointmentStatuses();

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
  const specialistId = payload.specialistId;
  const serviceId = payload.serviceId;
  const startDate = new Date(
    typeof payload.appointmentDate === 'string' ? payload.appointmentDate : ''
  );
  const notes =
    typeof payload.notes === 'string' && payload.notes.trim() ? payload.notes.trim() : null;

  const errors = {};
  collectUnknownFields(
    payload,
    ['specialistId', 'serviceId', 'appointmentDate', 'notes'],
    errors
  );
  if (typeof specialistId !== 'number' || !Number.isInteger(specialistId) || specialistId <= 0) {
    errors.specialistId = 'Укажите корректный specialistId';
  }
  if (typeof serviceId !== 'number' || !Number.isInteger(serviceId) || serviceId <= 0) {
    errors.serviceId = 'Укажите корректный serviceId';
  }
  if (!isIsoDateTime(payload.appointmentDate)) {
    errors.appointmentDate = 'Укажите корректную дату и время записи (ISO-строка)';
  }
  if (payload.notes !== undefined && payload.notes !== null && typeof payload.notes !== 'string') {
    errors.notes = 'Заметка должна быть строкой';
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных записи', errors);
  }

  validateBookingStart(startDate);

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
  if (!specialistCanPerformService(specialist, service)) {
    throw ApiError.badRequest('Выбранный специалист не оказывает эту услугу');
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
      status: 'CONFIRMED',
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
      Object.keys(payload).some((field) => field !== 'status') ||
      payload.appointmentDate !== undefined ||
      payload.specialistId !== undefined ||
      payload.serviceId !== undefined ||
      payload.notes !== undefined;

    if (attemptedOtherFields || payload.status !== 'CANCELLED') {
      throw ApiError.forbidden(
        'Клиент может только перевести свою запись в статус CANCELLED'
      );
    }
    if (
      ['CANCELLED', 'COMPLETED'].includes(existing.status) ||
      existing.appointmentDate <= new Date()
    ) {
      throw ApiError.badRequest('Уже начавшуюся или завершённую запись отменить нельзя');
    }

    return prisma.appointment.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: APPOINTMENT_INCLUDE,
    });
  }

  const errors = {};
  collectUnknownFields(payload, ['appointmentDate', 'notes'], errors);
  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Некорректные поля обновления записи', errors);
  }

  const data = {};
  if (payload.notes !== undefined) {
    if (payload.notes !== null && typeof payload.notes !== 'string') {
      throw ApiError.badRequest('Заметка должна быть строкой');
    }
    data.notes =
      typeof payload.notes === 'string' && payload.notes.trim() ? payload.notes.trim() : null;
  }

  if (payload.appointmentDate !== undefined) {
    if (!isIsoDateTime(payload.appointmentDate)) {
      throw ApiError.badRequest('Некорректный формат appointmentDate');
    }
    const nextStart = new Date(payload.appointmentDate);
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