import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { pool } from '../src/database/pool.js';
import { app, PASSWORD, uid, superAdminToken, createClinicWithDoctor, addMember } from '../test-utils/helpers.js';

after(() => pool.end());
const auth = (t) => ['Authorization', `Bearer ${t}`];

test('health reports database up', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.body.database, 'up');
});

test('protected routes reject missing or bad tokens', async () => {
  assert.equal((await request(app).get('/api/clinics/current')).status, 401);
  assert.equal((await request(app).get('/api/clinics/current').set(...auth('garbage'))).status, 401);
});

test('login: wrong password and unknown user get the same 401', async () => {
  const admin = await superAdminToken();
  const { email } = await createClinicWithDoctor(admin);
  const a = await request(app).post('/api/auth/login').send({ email, password: 'wrong-password-1' });
  const b = await request(app).post('/api/auth/login').send({ email: `nobody-${uid()}@test.local`, password: 'wrong-password-1' });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test('account locks after repeated failures', async () => {
  const admin = await superAdminToken();
  const { email } = await createClinicWithDoctor(admin);
  for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').send({ email, password: 'wrong-password-1' });
  const r = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  assert.equal(r.status, 429);
});

test('unactivated doctor cannot log in; activation sets password; token is single use', async () => {
  const admin = await superAdminToken();
  const email = `doc-${uid()}@test.local`;
  const c = await request(app).post('/api/clinics').set(...auth(admin)).send({ name: 'Act Clinic', doctor: { fullName: 'Dr A', email } });
  assert.equal(c.status, 201);
  assert.equal((await request(app).post('/api/auth/login').send({ email, password: PASSWORD })).status, 401);
  const token = c.body.devActivationToken;
  assert.equal((await request(app).post('/api/auth/reset-password').send({ token, password: PASSWORD })).status, 200);
  assert.equal((await request(app).post('/api/auth/reset-password').send({ token, password: PASSWORD })).status, 400);
  assert.equal((await request(app).post('/api/auth/login').send({ email, password: PASSWORD })).status, 200);
});

test('weak passwords are rejected', async () => {
  const r = await request(app).post('/api/auth/reset-password').send({ token: 'x'.repeat(30), password: 'short' });
  assert.equal(r.status, 400);
});

test('refresh rotates tokens; logout revokes', async () => {
  const admin = await superAdminToken();
  const { email } = await createClinicWithDoctor(admin);
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  assert.ok(login.headers['set-cookie'][0].includes('HttpOnly'));
  const old = login.headers['set-cookie'][0].split(';')[0];
  assert.equal((await agent.post('/api/auth/refresh')).status, 200);
  // replaying the old (rotated) cookie must fail
  assert.equal((await request(app).post('/api/auth/refresh').set('Cookie', old)).status, 401);
  assert.equal((await agent.post('/api/auth/logout')).status, 204);
  assert.equal((await agent.post('/api/auth/refresh')).status, 401);
});

test('forgot-password gives identical public response for unknown emails', async () => {
  const r = await request(app).post('/api/auth/forgot-password').send({ email: `x-${uid()}@test.local` });
  assert.equal(r.status, 200);
  assert.match(r.body.message, /If that email exists/);
});

test('only super admin can create clinics', async () => {
  const admin = await superAdminToken();
  const { token, clinic } = await createClinicWithDoctor(admin);
  const r = await request(app).post('/api/clinics').set(...auth(token)).send({ name: 'Evil', doctor: { fullName: 'X', email: `x-${uid()}@test.local` } });
  assert.equal(r.status, 403);
  const rec = await addMember(clinic.id, 'receptionist');
  assert.equal((await request(app).post('/api/clinics').set(...auth(rec.token)).send({ name: 'Evil2', doctor: { fullName: 'X', email: `y-${uid()}@test.local` } })).status, 403);
});

test('doctor reads and updates own clinic; receptionist/worker can read but not update', async () => {
  const admin = await superAdminToken();
  const { token, clinic } = await createClinicWithDoctor(admin);
  const cur = await request(app).get('/api/clinics/current').set(...auth(token));
  assert.equal(cur.body.id, clinic.id);
  assert.equal((await request(app).patch(`/api/clinics/${clinic.id}`).set(...auth(token)).send({ phone: '99999' })).status, 200);
  for (const role of ['receptionist', 'worker']) {
    const m = await addMember(clinic.id, role);
    assert.equal((await request(app).get('/api/clinics/current').set(...auth(m.token))).status, 200);
    assert.equal((await request(app).patch(`/api/clinics/${clinic.id}`).set(...auth(m.token)).send({ phone: '1' })).status, 403);
  }
});

test('CLINIC ISOLATION: Clinic A doctor cannot modify or see Clinic B', async () => {
  const admin = await superAdminToken();
  const A = await createClinicWithDoctor(admin, 'A');
  const B = await createClinicWithDoctor(admin, 'B');
  // tampering with the id in the URL
  const patch = await request(app).patch(`/api/clinics/${B.clinic.id}`).set(...auth(A.token)).send({ name: 'Hacked' });
  assert.equal(patch.status, 404);
  // tampering with clinic id via body/query/header is ignored: still resolves to A
  const cur = await request(app).get(`/api/clinics/current?clinic_id=${B.clinic.id}`).set(...auth(A.token)).set('x-clinic-id', B.clinic.id);
  assert.equal(cur.body.id, A.clinic.id);
  const check = await request(app).get('/api/clinics/current').set(...auth(B.token));
  assert.notEqual(check.body.name, 'Hacked');
});

test('deactivated membership loses access immediately', async () => {
  const admin = await superAdminToken();
  const { clinic } = await createClinicWithDoctor(admin);
  const rec = await addMember(clinic.id, 'receptionist');
  await pool.query('UPDATE clinic_members SET is_active=false WHERE clinic_id=$1 AND role=$2', [clinic.id, 'receptionist']);
  assert.equal((await request(app).get('/api/clinics/current').set(...auth(rec.token))).status, 403);
});

test('settings: doctor can clear optional clinic fields; name stays required', async () => {
  const admin = await superAdminToken();
  const { token, clinic } = await createClinicWithDoctor(admin);
  const url = `/api/clinics/${clinic.id}`;
  await request(app).patch(url).set(...auth(token)).send({ phone: '12345', address: 'Street 1' });
  const r = await request(app).patch(url).set(...auth(token)).send({ phone: '', email: '', address: '' });
  assert.equal(r.status, 200);
  assert.equal(r.body.phone, null); assert.equal(r.body.address, null);
  assert.equal(r.body.name, clinic.name);
  assert.equal((await request(app).patch(url).set(...auth(token)).send({ name: 'x' })).status, 400);
  assert.equal((await request(app).patch(url).set(...auth(token)).send({ name: 'Sri Test Homeo' })).body.name, 'Sri Test Homeo');
});

test('change password: needs current password, enforces rules, signs other sessions out', async () => {
  const admin = await superAdminToken();
  const { email } = await createClinicWithDoctor(admin);
  const login = (pw) => request(app).post('/api/auth/login').send({ email, password: pw });
  const first = await login(PASSWORD);
  assert.equal(first.status, 200);
  const tok = first.body.accessToken;
  const other = first.headers['set-cookie'];
  const NEW = 'Brand-new-pass-99';
  const bad = await request(app).post('/api/auth/change-password').set(...auth(tok)).send({ currentPassword: 'wrong-pass-123', newPassword: NEW });
  assert.equal(bad.status, 400);
  assert.equal((await request(app).post('/api/auth/change-password').set(...auth(tok)).send({ currentPassword: PASSWORD, newPassword: 'short1' })).status, 400);
  assert.equal((await request(app).post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: NEW })).status, 401);
  const ok = await request(app).post('/api/auth/change-password').set(...auth(tok)).send({ currentPassword: PASSWORD, newPassword: NEW });
  assert.equal(ok.status, 200);
  assert.ok(ok.headers['set-cookie']);
  assert.equal((await request(app).post('/api/auth/refresh').set('Cookie', other)).status, 401);   // old session revoked
  assert.equal((await request(app).post('/api/auth/refresh').set('Cookie', ok.headers['set-cookie'])).status, 200);   // this device continues
  assert.equal((await login(PASSWORD)).status, 401);
  assert.equal((await login(NEW)).status, 200);
});

test('profile: user can edit own name only; validated; needs sign-in', async () => {
  const admin = await superAdminToken();
  const { token } = await createClinicWithDoctor(admin);
  const r = await request(app).patch('/api/auth/me').set(...auth(token)).send({ fullName: '  Dr. New Name ' });
  assert.equal(r.status, 200);
  assert.equal(r.body.fullName, 'Dr. New Name');
  assert.equal((await request(app).get('/api/auth/me').set(...auth(token))).body.fullName, 'Dr. New Name');
  assert.equal((await request(app).patch('/api/auth/me').set(...auth(token)).send({ fullName: 'x' })).status, 400);
  assert.equal((await request(app).patch('/api/auth/me').set(...auth(token)).send({ fullName: 'Okay Name', role: 'worker' })).status, 400);   // no extra fields
  assert.equal((await request(app).patch('/api/auth/me').send({ fullName: 'Okay Name' })).status, 401);
});

test('seat limits: one doctor and at most two staff logins per clinic; a freed seat can be reused', async () => {
  const admin = await superAdminToken();
  const { clinic } = await createClinicWithDoctor(admin, 'Seats');
  const a = await addMember(clinic.id, 'receptionist');
  await addMember(clinic.id, 'worker');
  await assert.rejects(addMember(clinic.id, 'worker'), /at most 2 staff/);
  await assert.rejects(addMember(clinic.id, 'doctor'), /one_active_doctor_per_clinic|duplicate key/);
  await pool.query(`UPDATE clinic_members SET is_active=false WHERE clinic_id=$1 AND role='receptionist'`, [clinic.id]);
  assert.ok((await addMember(clinic.id, 'receptionist')).token);                       // seat freed, new person fits
  assert.ok(a.email);
});
