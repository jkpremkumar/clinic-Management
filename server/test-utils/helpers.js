import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import * as users from '../src/repositories/users.repo.js';
import { hashPassword } from '../src/services/auth.service.js';

export const app = createApp();
export const PASSWORD = 'Test-pass-12345';
export const uid = () => randomUUID().slice(0, 8);

export async function superAdminToken() {
  const email = `admin-${uid()}@test.local`;
  await users.create(pool, { email, fullName: 'Test Admin', passwordHash: await hashPassword(PASSWORD), isSuperAdmin: true });
  const r = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return r.body.accessToken;
}

// Creates a clinic + activated doctor; returns { clinic, email, token }
export async function createClinicWithDoctor(adminToken, label = 'Clinic') {
  const email = `doc-${uid()}@test.local`;
  const r = await request(app).post('/api/clinics').set('Authorization', `Bearer ${adminToken}`)
    .send({ name: `${label} ${uid()}`, doctor: { fullName: 'Dr Test', email } });
  await request(app).post('/api/auth/reset-password').send({ token: r.body.devActivationToken, password: PASSWORD });
  const login = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return { clinic: r.body.clinic, email, token: login.body.accessToken, createRes: r };
}

export async function addMember(clinicId, role) {
  const email = `${role}-${uid()}@test.local`;
  const u = await users.create(pool, { email, fullName: `Test ${role}`, passwordHash: await hashPassword(PASSWORD) });
  await users.addMember(pool, { clinicId, userId: u.id, role });
  const login = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return { email, token: login.body.accessToken };
}
