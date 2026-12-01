import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

const DEFAULT_SPECIALIST_PHOTOS = {
  mollySantana: '/imgs/Molly%20Santana.jpg',
  nailArtist: '/imgs/k3.png',
  barberOne: "/imgs/pz'.jpg",
  barberTwo: '/imgs/1oneam.jpg',
};

async function main() {
  await prisma.appointment.deleteMany();
  await prisma.service.deleteMany();
  await prisma.specialist.deleteMany();
  await prisma.user.deleteMany();

  const adminHash = await argon2.hash('Admin123!');
  const userHash1 = await argon2.hash('User123!');
  const userHash2 = await argon2.hash('!321resU')

  await prisma.user.create({
    data: {
      email: 'admin@salon.com',
      name: 'Администратор Салона',
      phone: '+71231231231',
      passwordHash: adminHash,
      role: 'ADMIN',
    },
  });

  const client1 = await prisma.user.create({
    data: {
      email: 'angela@mail.com',
      name: 'Анжела',
      phone: '+71111111111',
      passwordHash: userHash1,
      role: 'USER',
    },
  });

  const client2 = await prisma.user.create({
    data: {
      email: 'timur@mail.com',
      name: 'Тимур',
      phone: '+72222222222',
      passwordHash: userHash2,
      role: 'USER',
    },
  });

  const spec1 = await prisma.specialist.create({
    data: {
      fullName: 'Molly Santana',
      specialization: 'Топ-стилист / Колорист',
      bio: 'Опыт работы 7 лет, сложное окрашивание и уход за волосами.',
      imageUrl: DEFAULT_SPECIALIST_PHOTOS.mollySantana,
      workStartHour: 10,
      workEndHour: 19,
      isActive: true,
    },
  });

  const spec2 = await prisma.specialist.create({
    data: {
      fullName: 'k3',
      specialization: 'Мастер ногтевого сервиса',
      bio: 'Аппаратный маникюр, наращивание и дизайн ногтей.',
      imageUrl: DEFAULT_SPECIALIST_PHOTOS.nailArtist,
      workStartHour: 9,
      workEndHour: 18,
      isActive: true,
    },
  });

  const spec3 = await prisma.specialist.create({
    data: {
      fullName: 'pz\'',
      specialization: 'Барбер / Мужской стилист',
      bio: 'Мужские стрижки, оформление бороды и бритьё.',
      imageUrl: DEFAULT_SPECIALIST_PHOTOS.barberOne,
      workStartHour: 10,
      workEndHour: 19,
      isActive: true,
    },
  });

  const spec4 = await prisma.specialist.create({
    data: {
      fullName: '1oneam',
      specialization: 'Барбер / Мужской стилист',
      bio: 'Мужские стрижки, оформление бороды и бритьё.',
      imageUrl: DEFAULT_SPECIALIST_PHOTOS.barberTwo,
      workStartHour: 9,
      workEndHour: 18,
      isActive: true,
    },
  });

  const serviceHaircut = await prisma.service.create({
    data: {
      title: 'Женская модельная стрижка + укладка',
      description: 'Мытьё головы, стрижка по форме лица и салонная укладка.',
      price: 12000,
      durationMinutes: 60,
      category: 'Парикмахерский зал',
    },
  });

  const serviceManicure = await prisma.service.create({
    data: {
      title: 'Комбинированный маникюр с покрытием гель-лак',
      description: 'Обработка кутикулы, выравнивание базой и однотонное покрытие.',
      price: 9500,
      durationMinutes: 60,
      category: 'Ногтевой сервис',
    },
  });

  const serviceMensCut = await prisma.service.create({
    data: {
      title: 'Мужская стрижка + укладка',
      description: 'Классическая или современная стрижка с мытьём головы.',
      price: 7000,
      durationMinutes: 45,
      category: 'Барбершоп',
    },
  });

  await prisma.service.create({
    data: {
      title: 'Оформление бороды',
      description: 'Подравнивание длины и оформление контуров с учётом формы лица.',
      price: 5000,
      durationMinutes: 30,
      category: 'Барбершоп',
    },
  });

  await prisma.service.createMany({
    data: [
      {
        title: 'Сложное окрашивание Airtouch',
        description: 'Щадящее осветление с плавным переходом и тонированием.',
        price: 45000,
        durationMinutes: 120,
        category: 'Парикмахерский зал',
      },
      {
        title: 'Уходовая SPA-процедура для волос',
        description: 'Глубокое восстановление и питание повреждённых волос.',
        price: 15000,
        durationMinutes: 60,
        category: 'Уход',
      },
    ],
  });

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setMinutes(0, 0, 0);

  const app1Start = new Date(tomorrow);
  app1Start.setHours(10, 0);
  const app1End = new Date(app1Start.getTime() + serviceHaircut.durationMinutes * 60000);

  const app2Start = new Date(tomorrow);
  app2Start.setHours(12, 0);
  const app2End = new Date(app2Start.getTime() + serviceManicure.durationMinutes * 60000);

  const app3Start = new Date(tomorrow);
  app3Start.setHours(14, 0);
  const app3End = new Date(app3Start.getTime() + serviceMensCut.durationMinutes * 60000);

  await prisma.appointment.createMany({
    data: [
      {
        userId: client1.id,
        specialistId: spec1.id,
        serviceId: serviceHaircut.id,
        appointmentDate: app1Start,
        endTime: app1End,
        status: 'CONFIRMED',
        notes: 'Просьба не убирать сильно длину.',
      },
      {
        userId: client1.id,
        specialistId: spec2.id,
        serviceId: serviceManicure.id,
        appointmentDate: app2Start,
        endTime: app2End,
        status: 'CONFIRMED',
        notes: 'Нюдовое покрытие.',
      },
      {
        userId: client2.id,
        specialistId: spec3.id,
        serviceId: serviceMensCut.id,
        appointmentDate: app3Start,
        endTime: app3End,
        status: 'CONFIRMED',
      },
    ],
  });

  console.log('Seed завершён: admin@salon.com / Admin123! и angela@mail.com / User123!');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });