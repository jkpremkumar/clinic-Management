import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { pool } from '../src/database/pool.js';
import { env } from '../src/config/env.js';
import { setClerkVerifier } from '../src/services/clerk.js';
import { app, superAdminToken, createClinicWithDoctor, uid } from '../test-utils/helpers.js';
import { makePdf } from '../test-utils/pdf.js';

after(() => pool.end());
afterEach(() => setClerkVerifier(null));

// Pretend Clerk checked the token: the token text is "<clerk id>|<email>|<verified>".
setClerkVerifier(null);
const fakeClerk = () => setClerkVerifier(async (token) => {
  const [clerkUserId, email, verified = 'yes'] = token.split('|');
  return { clerkUserId, email, emailVerified: verified === 'yes', fullName: 'Asha Rao' };
});
const google = (clerkId, email, verified) =>
  request(app).post('/api/auth/google').send({ token: `${clerkId}|${email}|${verified ?? 'yes'}`.padEnd(24, ' ') });
const H = (t) => ['Authorization', `Bearer ${t}`];
async function demoUser() {
  fakeClerk();
  const r = await google(`user_${uid()}`, `demo-${uid()}@gmail.test`).expect(200);
  return r.body;
}

test('Continue with Google: a new person gets a demo clinic of their own; signing in again reuses it', async () => {
  fakeClerk();
  const id = `user_${uid()}`, email = `asha-${uid()}@gmail.test`;
  const first = await google(id, email).expect(200);
  assert.equal(first.body.created, true);
  assert.equal(first.body.user.role, 'doctor');
  assert.equal(first.body.user.plan, 'demo');
  assert.equal(first.body.user.clinicName, "Asha's Clinic");
  assert.ok(new Date(first.body.user.demoExpiresAt) > new Date(Date.now() + (env.demo.days - 1) * 864e5));
  assert.match(String(first.headers['set-cookie']), /refresh_token=/);
  const again = await google(id, email).expect(200);
  assert.equal(again.body.created, false);
  assert.equal(again.body.user.clinicId, first.body.user.clinicId);
  // two demo users never share a clinic
  const other = await demoUser();
  assert.notEqual(other.user.clinicId, first.body.user.clinicId);
});

test('Google sign-in: unverified email refused; existing paid user keeps their clinic; super admin must use password', async () => {
  fakeClerk();
  assert.equal((await google(`user_${uid()}`, `x-${uid()}@gmail.test`, 'no')).status, 401);
  const admin = await superAdminToken();
  const paid = await createClinicWithDoctor(admin, 'Paid');
  const r = await google(`user_${uid()}`, paid.email).expect(200);
  assert.equal(r.body.created, false);
  assert.equal(r.body.user.clinicId, paid.clinic.id);
  assert.equal(r.body.user.plan, 'full');
  const sa = (await pool.query('SELECT email FROM users WHERE is_super_admin LIMIT 1')).rows[0].email;
  assert.equal((await google(`user_${uid()}`, sa)).status, 403);
});

test('Google sign-in is switched off until a Clerk key is set', async () => {
  setClerkVerifier(null);
  const saved = env.clerkSecretKey; env.clerkSecretKey = null;
  try { assert.equal((await google('user_x', 'a@b.test')).status, 503); } finally { env.clerkSecretKey = saved; }
});

test('demo limit: patients (deleting one does not give more room); a paid clinic has no such limit', async () => {
  const d = await demoUser();
  const add = (t, n) => request(app).post('/api/patients').set(...H(t)).send({ fullName: `Patient ${n}`, reportedIssue: 'x' });
  let last;
  for (let i = 1; i <= env.demo.maxPatients; i++) last = (await add(d.accessToken, i).expect(201)).body;
  const over = await add(d.accessToken, 99);
  assert.equal(over.status, 403);
  assert.equal(over.body.code, 'DEMO_LIMIT');
  assert.match(over.body.error, new RegExp(env.supportEmail.replace('.', '\\.')));
  await request(app).delete(`/api/patients/${last.id}`).set(...H(d.accessToken)).expect(204);
  assert.equal((await add(d.accessToken, 100)).status, 403);
  const s = (await request(app).get('/api/demo/status').set(...H(d.accessToken)).expect(200)).body;
  assert.deepEqual(s.patients, { used: env.demo.maxPatients, max: env.demo.maxPatients });
  const paid = await createClinicWithDoctor(await superAdminToken(), 'Paid');
  for (let i = 1; i <= env.demo.maxPatients + 1; i++) await add(paid.token, i).expect(201);
  assert.deepEqual((await request(app).get('/api/demo/status').set(...H(paid.token))).body, { plan: 'full' });
});

test('demo limit: reference books, then AI questions (small talk is free)', async () => {
  const d = await demoUser();
  const up = (n) => request(app).post(`/api/ai/documents?name=b${n}.pdf`).set(...H(d.accessToken)).set('Content-Type', 'application/pdf')
    .send(makePdf([`Drosera is described for a violent cough at night, book ${n}, ${uid()}.`]));
  const ids = [];
  for (let i = 1; i <= env.demo.maxBooks; i++) ids.push((await up(i).expect(202)).body.id);
  const third = await up(3);
  assert.equal(third.status, 403);
  assert.equal(third.body.code, 'DEMO_LIMIT');
  for (let i = 0; i < 40; i++) {   // wait until the books are read
    const list = (await request(app).get('/api/ai/documents').set(...H(d.accessToken))).body;
    if (list.every((b) => b.status !== 'processing')) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  const ask = (message, sessionId) => request(app).post('/api/ai/chat').set(...H(d.accessToken)).send({ message, sessionId }).expect(200);
  const hi = (await ask('hi')).body;
  assert.equal(hi.message.mode, 'chat');   // not counted
  // the chat began with 'hi': it is renamed after its first real question in the history list
  await ask('drosera cough at night', hi.sessionId);
  assert.equal((await request(app).get('/api/ai/sessions').set(...H(d.accessToken))).body.find((x) => x.id === hi.sessionId).title, 'drosera cough at night');
  for (let i = 1; i < env.demo.maxAiQuestions; i++) assert.notEqual((await ask('drosera cough at night')).body.message.mode, 'limit');
  const over = (await ask('drosera cough at night')).body.message;
  assert.equal(over.mode, 'limit');
  assert.match(over.content, /free AI questions/);
  assert.match(over.content, new RegExp(env.supportEmail.replace('.', '\\.')));
  const s = (await request(app).get('/api/demo/status').set(...H(d.accessToken))).body;
  assert.deepEqual(s.aiQuestions, { used: env.demo.maxAiQuestions, max: env.demo.maxAiQuestions });
  assert.deepEqual(s.books, { used: env.demo.maxBooks, max: env.demo.maxBooks });
});

test('a finished demo cannot be used or signed into again', async () => {
  const d = await demoUser();
  await request(app).get('/api/auth/me').set(...H(d.accessToken)).expect(200);
  await pool.query(`UPDATE clinics SET demo_expires_at = now() - interval '1 minute' WHERE id = $1`, [d.user.clinicId]);
  const me = await request(app).get('/api/patients').set(...H(d.accessToken));
  assert.equal(me.status, 403);
  assert.equal(me.body.code, 'DEMO_EXPIRED');
  assert.match(me.body.error, /free demo has ended/);
  const clerkId = (await pool.query('SELECT clerk_user_id FROM users WHERE id = $1', [d.user.id])).rows[0].clerk_user_id;
  fakeClerk();
  const again = await google(clerkId, d.user.email);
  assert.equal(again.status, 403);
  assert.equal(again.body.code, 'DEMO_EXPIRED');
});

test('Buy Clinq: the request is checked and saved (email is skipped when SMTP is not set)', async () => {
  const d = await demoUser();
  const bad = await request(app).post('/api/demo/buy').set(...H(d.accessToken)).send({ name: 'A', phone: 'abc', email: 'x' });
  assert.equal(bad.status, 400);
  const ok = await request(app).post('/api/demo/buy').set(...H(d.accessToken))
    .send({ name: 'Asha Rao', phone: '+91 98765 43210', email: 'asha@clinic.test', clinicName: 'Asha Clinic', city: 'Chennai', doctors: '2', message: 'Call me' });
  assert.equal(ok.status, 201);
  const row = (await pool.query('SELECT name, phone, doctors, emailed FROM buy_requests WHERE user_id = $1', [d.user.id])).rows[0];
  assert.deepEqual(row, { name: 'Asha Rao', phone: '+91 98765 43210', doctors: 2, emailed: false });
  await request(app).post('/api/demo/buy').send({ name: 'Asha Rao', phone: '9876543210', email: 'a@b.test' }).expect(401);
});
