import assert from 'node:assert/strict';
import test from 'node:test';
import { registerUser } from '../src/services/authService.js';
import { createAppointment, getAllAppointments } from '../src/services/appointmentService.js';
import { createService } from '../src/services/serviceService.js';
import { createSpecialist } from '../src/services/specialistService.js';
import { requireAuth, requireRole } from '../src/middleware/auth.js';
import { specialistCanPerformService } from '../src/utils/serviceSpecialist.js';

async function assertBadRequest(promise, fields) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.statusCode, 400);
    for (const field of fields) {
      assert.ok(error.errors[field], `Expected validation error for ${field}`);
    }
    return true;
  });
}

test('registration requires a phone number', async () => {
  await assertBadRequest(
    registerUser({
      email: 'client@example.com',
      password: 'User123!',
      name: 'Test Client',
    }),
    ['phone']
  );
});

test('public registration rejects a caller-supplied role', async () => {
  await assertBadRequest(
    registerUser({
      email: 'client@example.com',
      password: 'User123!',
      name: 'Test Client',
      phone: '+77005550101',
      role: 'ADMIN',
    }),
    ['role']
  );
});

test('service prices and durations must be numbers, not numeric strings', async () => {
  await assertBadRequest(
    createService({
      title: 'Test service',
      category: 'Hair',
      price: '12000',
      durationMinutes: '60',
    }),
    ['price', 'durationMinutes']
  );
});

test('specialist active flag must be a boolean', async () => {
  await assertBadRequest(
    createSpecialist({
      fullName: 'Test Specialist',
      specialization: 'Stylist',
      isActive: 'false',
    }),
    ['isActive']
  );
});

test('clients cannot set the appointment owner in the request body', async () => {
  await assertBadRequest(
    createAppointment(
      {
        userId: 99,
        specialistId: 1,
        serviceId: 1,
        appointmentDate: '2026-12-02T11:00:00+05:00',
      },
      { id: 1, role: 'USER' }
    ),
    ['userId']
  );
});

test('appointment list rejects an unsupported status filter', async () => {
  await assertBadRequest(
    getAllAppointments({ id: 1, role: 'USER' }, { status: 'UNKNOWN' }),
    ['status']
  );
});

test('role middleware rejects a user from an admin-only route', () => {
  let receivedError;
  requireRole('ADMIN')({ user: { role: 'USER' } }, {}, (error) => {
    receivedError = error;
  });

  assert.equal(receivedError.statusCode, 403);
});

test('authentication middleware rejects requests without a bearer token', async () => {
  let receivedError;
  await requireAuth({ headers: {} }, {}, (error) => {
    receivedError = error;
  });

  assert.equal(receivedError.statusCode, 401);
});

test('nail-service specialists match the nail-service category', () => {
  assert.equal(
    specialistCanPerformService(
      { specialization: 'Мастер ногтевого сервиса' },
      { category: 'Ногтевой сервис' }
    ),
    true
  );
});
