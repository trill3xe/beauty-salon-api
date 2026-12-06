import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { collectUnknownFields } from '../utils/validation.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  role: true,
  createdAt: true,
};

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

export async function getProfile(currentUser) {
  const user = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: SAFE_USER_SELECT,
  });

  if (!user) {
    throw ApiError.notFound('Профиль пользователя не найден');
  }

  return user;
}

export async function updateProfile(payload = {}, currentUser) {
  const errors = {};
  collectUnknownFields(payload, ['name', 'phone'], errors);

  if (payload.name === undefined && payload.phone === undefined) {
    errors.profile = 'Укажите имя или номер телефона';
  }

  const data = {};

  if (payload.name !== undefined) {
    if (typeof payload.name !== 'string') {
      errors.name = 'Имя должно быть строкой';
    } else {
      const name = payload.name.trim();
      if (name.length < 2) {
        errors.name = 'Имя должно содержать минимум 2 символа';
      } else {
        data.name = name;
      }
    }
  }

  if (payload.phone !== undefined) {
    if (payload.phone === null || payload.phone === '') {
      data.phone = null;
    } else if (typeof payload.phone !== 'string') {
      errors.phone = 'Телефон должен быть строкой';
    } else {
      const phone = payload.phone.trim();
      const normalizedPhone = phone.replace(/[\s()-]/g, '');
      if (!phone) {
        data.phone = null;
      } else if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
        errors.phone =
          'Укажите номер в международном формате, например +7 777 123 45 67';
      } else {
        data.phone = normalizedPhone;
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных профиля', errors);
  }

  const user = await prisma.user.update({
    where: { id: currentUser.id },
    data,
    select: SAFE_USER_SELECT,
  });

  return { user, token: signToken(user) };
}

export async function changeProfileEmail(payload = {}, currentUser) {
  const { email, password } = payload;
  const normalizedEmail =
    typeof email === 'string' ? email.trim().toLowerCase() : '';
  const errors = {};
  collectUnknownFields(payload, ['email', 'password'], errors);

  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
    errors.email = 'Укажите корректный email';
  }
  if (typeof password !== 'string' || !password) {
    errors.password = 'Для смены email укажите текущий пароль';
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации смены email', errors);
  }

  const userWithPassword = await prisma.user.findUnique({
    where: { id: currentUser.id },
  });

  if (!userWithPassword) {
    throw ApiError.notFound('Профиль пользователя не найден');
  }

  const valid = await argon2.verify(userWithPassword.passwordHash, password);
  if (!valid) {
    throw ApiError.unauthorized('Неверный пароль');
  }

  if (normalizedEmail !== userWithPassword.email) {
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing && existing.id !== currentUser.id) {
      throw ApiError.conflict('Пользователь с таким email уже зарегистрирован');
    }
  }

  const user = await prisma.user.update({
    where: { id: currentUser.id },
    data: { email: normalizedEmail },
    select: SAFE_USER_SELECT,
  });

  return { user, token: signToken(user) };
}
