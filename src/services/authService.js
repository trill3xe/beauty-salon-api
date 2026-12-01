import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { collectUnknownFields } from '../utils/validation.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

export async function registerUser(payload = {}) {
  const { email, password, name, phone } = payload;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const normalizedPhone =
    typeof phone === 'string' ? phone.trim().replace(/[\s()-]/g, '') : '';

  const errors = {};
  collectUnknownFields(payload, ['email', 'password', 'name', 'phone'], errors);
  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
    errors.email = 'Укажите корректный email';
  }
  if (typeof password !== 'string' || password.length < 6) {
    errors.password = 'Пароль должен содержать минимум 6 символов';
  }
  if (!trimmedName || trimmedName.length < 2) {
    errors.name = 'Имя должно содержать минимум 2 символа';
  }
  if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
    errors.phone = 'Укажите номер в международном формате, например +7 777 123 45 67';
  }

  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных регистрации', errors);
  }

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existing) {
    throw ApiError.conflict('Пользователь с таким email уже зарегистрирован');
  }

  const passwordHash = await argon2.hash(password);

  const user = await prisma.user.create({
    data: {
      email: normalizedEmail,
      name: trimmedName,
      phone: normalizedPhone,
      passwordHash,
      role: 'USER',
    },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      role: true,
      createdAt: true,
    },
  });

  const token = signToken(user);
  return { user, token };
}

export async function loginUser(payload = {}) {
  const { email, password } = payload;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const errors = {};
  collectUnknownFields(payload, ['email', 'password'], errors);

  if (!normalizedEmail || typeof password !== 'string' || !password) {
    errors.credentials = 'Необходимо указать email и пароль';
  }
  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Ошибка валидации данных входа', errors);
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw ApiError.unauthorized('Неверный email или пароль');
  }

  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) {
    throw ApiError.unauthorized('Неверный email или пароль');
  }

  const safeUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
  };

  const token = signToken(safeUser);
  return { user: safeUser, token };
}