import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  if (process.env.npm_lifecycle_event === 'test:integration') {
    throw new Error(
      'Set TEST_DATABASE_URL to a dedicated PostgreSQL database whose name contains "test"'
    );
  }

  test('API integration flow (set TEST_DATABASE_URL to a dedicated test database)', {
    skip: true,
  }, () => {});
} else {
  const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.slice(1));
  assert.match(
    databaseName,
    /(?:^|[_-])test(?:$|[_-])/i,
    'TEST_DATABASE_URL must point to a database whose name contains "test"'
  );

  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.JWT_SECRET = `integration-test-${randomUUID()}`;
  process.env.JWT_EXPIRES_IN = '5m';

  const [{ default: app }, { default: prisma }, { default: argon2 }, { default: request }] =
    await Promise.all([
      import('../src/app.js'),
      import('../src/config/db.js'),
      import('argon2'),
      import('supertest'),
    ]);

  test('authenticates users and enforces CRUD, role, ownership, and booking rules', async () => {
    await prisma.$connect();

    const suffix = randomUUID();
    const adminEmail = `admin-${suffix}@example.test`;
    const clientEmail = `client-${suffix}@example.test`;
    const otherEmail = `other-${suffix}@example.test`;
    const createdUserIds = [];
    const appointmentIds = [];
    let serviceId;
    let specialistId;

    try {
      const admin = await prisma.user.create({
        data: {
          email: adminEmail,
          name: 'Integration Admin',
          passwordHash: await argon2.hash('TestPassword123!'),
          role: 'ADMIN',
        },
      });
      createdUserIds.push(admin.id);

      const clientRegistration = await request(app)
        .post('/api/auth/register')
        .send({
          email: clientEmail,
          password: 'TestPassword123!',
          name: 'Integration Client',
          phone: '+77015550101',
        });

      assert.equal(clientRegistration.status, 201);
      assert.equal(clientRegistration.body.data.user.role, 'USER');
      assert.equal('passwordHash' in clientRegistration.body.data.user, false);
      const clientId = clientRegistration.body.data.user.id;
      createdUserIds.push(clientId);

      const clientLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: clientEmail, password: 'TestPassword123!' });
      assert.equal(clientLogin.status, 200);
      const clientToken = clientLogin.body.data.token;

      const otherRegistration = await request(app)
        .post('/api/auth/register')
        .send({
          email: otherEmail,
          password: 'TestPassword123!',
          name: 'Other Client',
          phone: '+77015550102',
        });
      assert.equal(otherRegistration.status, 201);
      createdUserIds.push(otherRegistration.body.data.user.id);

      const adminLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: adminEmail, password: 'TestPassword123!' });
      assert.equal(adminLogin.status, 200);
      const adminToken = adminLogin.body.data.token;

      const userCannotCreateService = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          title: 'Forbidden service',
          category: 'Парикмахерский зал',
          price: 5000,
          durationMinutes: 30,
        });
      assert.equal(userCannotCreateService.status, 403);

      const createdService = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Integration haircut',
          category: 'Парикмахерский зал',
          price: 5000,
          durationMinutes: 30,
        });
      assert.equal(createdService.status, 201);
      serviceId = createdService.body.data.id;

      const createdSpecialist = await request(app)
        .post('/api/specialists')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          fullName: 'Integration Specialist',
          specialization: 'Стилист',
          workStartHour: 9,
          workEndHour: 19,
        });
      assert.equal(createdSpecialist.status, 201);
      specialistId = createdSpecialist.body.data.id;

      const listedService = await request(app).get(`/api/services/${serviceId}`);
      assert.equal(listedService.status, 200);
      assert.equal(listedService.body.data.title, 'Integration haircut');

      const updatedService = await request(app)
        .patch(`/api/services/${serviceId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ price: 6000 });
      assert.equal(updatedService.status, 200);
      assert.equal(updatedService.body.data.price, 6000);

      const appointmentDate = new Date();
      appointmentDate.setDate(appointmentDate.getDate() + 1);
      appointmentDate.setHours(11, 0, 0, 0);
      const appointmentBody = {
        specialistId,
        serviceId,
        appointmentDate: appointmentDate.toISOString(),
        notes: 'Integration test',
      };

      const createdAppointment = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${clientToken}`)
        .send(appointmentBody);
      assert.equal(createdAppointment.status, 201);
      const appointmentId = createdAppointment.body.data.id;
      appointmentIds.push(appointmentId);
      assert.equal(createdAppointment.body.data.userId, clientId);
      assert.ok(createdAppointment.body.data.endTime);

      const conflictingAppointment = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${clientToken}`)
        .send(appointmentBody);
      assert.equal(conflictingAppointment.status, 409);

      const clientAppointments = await request(app)
        .get('/api/appointments')
        .set('Authorization', `Bearer ${clientToken}`);
      assert.equal(clientAppointments.status, 200);
      assert.ok(clientAppointments.body.data.some((item) => item.id === appointmentId));

      const otherLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: otherEmail, password: 'TestPassword123!' });
      assert.equal(otherLogin.status, 200);
      const otherToken = otherLogin.body.data.token;

      const foreignAppointment = await request(app)
        .get(`/api/appointments/${appointmentId}`)
        .set('Authorization', `Bearer ${otherToken}`);
      assert.equal(foreignAppointment.status, 403);

      const cancelledAppointment = await request(app)
        .patch(`/api/appointments/${appointmentId}`)
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ status: 'CANCELLED' });
      assert.equal(cancelledAppointment.status, 200);
      assert.equal(cancelledAppointment.body.data.status, 'CANCELLED');

      const deletedAppointment = await request(app)
        .delete(`/api/appointments/${appointmentId}`)
        .set('Authorization', `Bearer ${clientToken}`);
      assert.equal(deletedAppointment.status, 200);
      appointmentIds.length = 0;

      const deletedService = await request(app)
        .delete(`/api/services/${serviceId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(deletedService.status, 200);
      serviceId = undefined;

      const deletedSpecialist = await request(app)
        .delete(`/api/specialists/${specialistId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(deletedSpecialist.status, 200);
      specialistId = undefined;
    } finally {
      if (appointmentIds.length) {
        await prisma.appointment.deleteMany({ where: { id: { in: appointmentIds } } });
      }
      if (specialistId) {
        await prisma.specialist.deleteMany({ where: { id: specialistId } });
      }
      if (serviceId) {
        await prisma.service.deleteMany({ where: { id: serviceId } });
      }
      if (createdUserIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      await prisma.$disconnect();
    }
  });
}
