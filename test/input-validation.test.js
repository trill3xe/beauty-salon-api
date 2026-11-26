import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';
import {
  createAppointment,
  getAllAppointments,
} from '../src/services/appointmentService.js';
import { registerUser } from '../src/services/authService.js';
import { createService } from '../src/services/serviceService.js';
import {
  createSpecialist,
  getSpecialistSchedule,
} from '../src/services/specialistService.js';

async function assertBadRequest(action) {
  await assert.rejects(action, (error) => error.statusCode === 400);
}

test('rejects a string instead of numeric service fields', async () => {
  await assertBadRequest(
    createService({
      title: 'Стрижка',
      category: 'Волосы',
      price: '12000',
      durationMinutes: 60,
    })
  );
});

test('rejects string booleans for specialist active state', async () => {
  await assertBadRequest(
    createSpecialist({
      fullName: 'Айдана Бекова',
      specialization: 'Стилист',
      isActive: 'false',
    })
  );
});

test('rejects invalid appointment status filters instead of ignoring them', async () => {
  await assertBadRequest(
    getAllAppointments({ id: 1, role: 'ADMIN' }, { status: 'UNKNOWN' })
  );
});

test('rejects client-supplied appointment owner IDs', async () => {
  await assertBadRequest(
    createAppointment(
      {
        userId: 99,
        specialistId: 1,
        serviceId: 1,
        appointmentDate: '2026-11-28T11:00:00.000Z',
      },
      { id: 1, role: 'USER' }
    )
  );
});

test('rejects invalid calendar dates in appointment requests', async () => {
  await assertBadRequest(
    createAppointment(
      {
        specialistId: 1,
        serviceId: 1,
        appointmentDate: '2026-02-31T11:00:00.000Z',
      },
      { id: 1, role: 'USER' }
    )
  );
});

test('rejects string IDs in appointment request bodies', async () => {
  await assertBadRequest(
    createAppointment(
      {
        specialistId: '1',
        serviceId: 1,
        appointmentDate: '2026-11-28T11:00:00.000Z',
      },
      { id: 1, role: 'USER' }
    )
  );
});

test('rejects impossible dates in specialist schedule queries', async () => {
  await assertBadRequest(getSpecialistSchedule(1, '2026-02-31'));
});

test('rejects attempts to set a role during public registration', async () => {
  await assertBadRequest(
    registerUser({
      email: 'client@example.com',
      password: 'StrongPass123',
      name: 'Client Name',
      role: 'ADMIN',
    })
  );
});

test('API returns a JSON 400 for non-object JSON request bodies', async () => {
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '[]',
    });

    assert.equal(response.status, 400);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.equal((await response.json()).success, false);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
