import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import app from '../src/app.js';

test('GET /api/health returns the API status', async () => {
  const response = await request(app).get('/api/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    success: true,
    message: 'Beauty Salon API is running',
  });
});

test('protected appointment routes reject requests without a token', async () => {
  const response = await request(app).get('/api/appointments');

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
});

test('registration validates input before accessing the database', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email: 'not-an-email', password: 'short', name: 'A', phone: '123' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.ok(response.body.errors);
});

test('API rejects non-object JSON request bodies', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .set('Content-Type', 'application/json')
    .send('[]');

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
});

test('unknown routes return a JSON 404 response', async () => {
  const response = await request(app).get('/api/does-not-exist');

  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(typeof response.body.message, 'string');
});
