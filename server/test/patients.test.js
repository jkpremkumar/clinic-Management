import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import pg from 'pg';
import { pool, withClinic } from '../src/database/pool.js';
import { app, superAdminToken, createClinicWithDoctor, addMember } from '../test-utils/helpers.js';

after(() => pool.end());
const auth = (t) => ['Authorization', `Bearer ${t}`];
const sample = (o = {}) => ({ fullName: 'R. Kumar', phone: '98765 43210', age: 34, gender: 'Male', reportedIssue: 'Headache for three days', ...o });

async function setup() {
  const admin = await superAdminToken();
  const A = await createClinicWithDoctor(admin, 'A');
  const B = await createClinicWithDoctor(admin, 'B');
  return { A, B, recA: await addMember(A.clinic.id, 'receptionist'), workA: await addMember(A.clinic.id, 'worker') };
}

test('doctor registers patients; codes are sequential per clinic starting at PT-1001', async () => {
  const { A, B } = await setup();
  const p1 = await request(app).post('/api/patients').set(...auth(A.token)).send(sample());
  const p2 = await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ fullName: 'S. Meena' }));
  const b1 = await request(app).post('/api/patients').set(...auth(B.token)).send(sample());
  assert.equal(p1.status, 201);
  assert.equal(p1.body.patientCode, 'PT-1001');
  assert.equal(p2.body.patientCode, 'PT-1002');
  assert.equal(b1.body.patientCode, 'PT-1001');          // independent numbering per clinic
  assert.match(p1.body.registrationDate, /^\d{4}-\d{2}-\d{2}$/);
});

test('concurrent registrations never produce duplicate codes', async () => {
  const { A } = await setup();
  const rs = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    request(app).post('/api/patients').set(...auth(A.token)).send(sample({ fullName: `Patient ${i}x` }))));
  const codes = rs.map((r) => r.body.patientCode);
  assert.ok(rs.every((r) => r.status === 201));
  assert.equal(new Set(codes).size, 8);
});

test('validation: missing name/issue/phone and unknown fields are rejected', async () => {
  const { A } = await setup();
  const post = (b) => request(app).post('/api/patients').set(...auth(A.token)).send(b);
  assert.equal((await post({ phone: '9876543210', reportedIssue: 'x' })).status, 400); // name missing
  assert.equal((await post(sample({ reportedIssue: '' }))).status, 400);
  assert.equal((await post(sample({ phone: 'abc' }))).status, 400);
  assert.equal((await post(sample({ clinic_id: 'x' }))).status, 400);   // cannot smuggle clinic id
  assert.equal((await post(sample({ registrationDate: '2020-01-01' }))).status, 400);
});

test('search and status filter', async () => {
  const { A } = await setup();
  const post = (b) => request(app).post('/api/patients').set(...auth(A.token)).send(sample(b));
  await post({ fullName: 'Alpha One', phone: '1111111111' });
  await post({ fullName: 'Beta Two', phone: '2222222222', status: 'Follow-up' });
  const get = (q) => request(app).get('/api/patients').query(q).set(...auth(A.token));
  assert.equal((await get({ search: 'alpha' })).body.total, 1);
  assert.equal((await get({ search: '2222' })).body.items[0].fullName, 'Beta Two');
  assert.equal((await get({ status: 'Follow-up' })).body.total, 1);
  assert.equal((await get({ search: '%' })).body.total, 0);             // wildcard is escaped
});

test('doctor edits a patient', async () => {
  const { A } = await setup();
  const p = (await request(app).post('/api/patients').set(...auth(A.token)).send(sample())).body;
  const r = await request(app).patch(`/api/patients/${p.id}`).set(...auth(A.token)).send({ status: 'Follow-up', notes: 'Prefers morning visits' });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'Follow-up');
  assert.equal(r.body.notes, 'Prefers morning visits');
  assert.equal((await request(app).patch(`/api/patients/${p.id}`).set(...auth(A.token)).send({})).status, 400);
});

test('receptionist: can register and edit contact details, cannot see notes or edit clinical fields', async () => {
  const { A, recA } = await setup();
  const d = (await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ notes: 'Confidential doctor note' }))).body;
  const list = await request(app).get('/api/patients').set(...auth(recA.token));
  assert.equal(list.status, 200);
  assert.ok(!('notes' in list.body.items[0]));
  assert.ok(!('notes' in (await request(app).get(`/api/patients/${d.id}`).set(...auth(recA.token))).body));

  const created = await request(app).post('/api/patients').set(...auth(recA.token)).send(sample({ fullName: 'Desk Patient', notes: 'sneaky' }));
  assert.equal(created.status, 201);
  assert.ok(!('notes' in created.body));
  assert.equal((await request(app).get(`/api/patients/${created.body.id}`).set(...auth(A.token))).body.notes ?? null, null);

  assert.equal((await request(app).patch(`/api/patients/${d.id}`).set(...auth(recA.token)).send({ phone: '99999 99999' })).status, 200);
  assert.equal((await request(app).patch(`/api/patients/${d.id}`).set(...auth(recA.token)).send({ notes: 'x' })).status, 403);
  assert.equal((await request(app).patch(`/api/patients/${d.id}`).set(...auth(recA.token)).send({ status: 'Inactive' })).status, 403);
  assert.equal((await request(app).get(`/api/patients/${d.id}/document`).set(...auth(recA.token))).status, 403);
});

test('worker: read-only patient list/detail without medical details; no write, document or delete', async () => {
  const { A, B, workA } = await setup();
  const d = (await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ notes: 'Confidential', reportedIssue: 'Secret complaint' }))).body;
  const list = await request(app).get('/api/patients').set(...auth(workA.token));
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  const w = (await request(app).get(`/api/patients/${d.id}`).set(...auth(workA.token)));
  assert.equal(w.status, 200);
  assert.equal(w.body.fullName, 'R. Kumar');
  assert.ok(!('reportedIssue' in w.body) && !('notes' in w.body), 'no medical details for workers');
  assert.ok(!('reportedIssue' in list.body.items[0]) && !('notes' in list.body.items[0]));
  // searching must not leak the hidden issue text
  assert.equal((await request(app).get('/api/patients').query({ search: 'Secret' }).set(...auth(workA.token))).body.total, 0);
  assert.equal((await request(app).get('/api/patients').query({ search: 'Secret' }).set(...auth(A.token))).body.total, 1);
  // everything else stays closed
  assert.equal((await request(app).post('/api/patients').set(...auth(workA.token)).send(sample())).status, 403);
  assert.equal((await request(app).patch(`/api/patients/${d.id}`).set(...auth(workA.token)).send({ phone: '99999 99999' })).status, 403);
  assert.equal((await request(app).delete(`/api/patients/${d.id}`).set(...auth(workA.token))).status, 403);
  assert.equal((await request(app).get(`/api/patients/${d.id}/document`).set(...auth(workA.token))).status, 403);
  assert.equal((await request(app).get(`/api/patients/${d.id}/visits`).set(...auth(workA.token))).status, 403);
  // and only their own clinic's patients
  const b = (await request(app).post('/api/patients').set(...auth(B.token)).send(sample())).body;
  assert.equal((await request(app).get(`/api/patients/${b.id}`).set(...auth(workA.token))).status, 404);
});

test('unauthenticated requests are rejected', async () => {
  assert.equal((await request(app).get('/api/patients')).status, 401);
  assert.equal((await request(app).post('/api/patients').send(sample())).status, 401);
});

test('document: doctor gets clinic + patient record', async () => {
  const { A } = await setup();
  const d = (await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ notes: 'N' }))).body;
  const r = await request(app).get(`/api/patients/${d.id}/document`).set(...auth(A.token));
  assert.equal(r.status, 200);
  assert.equal(r.body.patient.patientCode, d.patientCode);
  assert.equal(r.body.clinic.name, A.clinic.name);
  assert.ok(Array.isArray(r.body.visits));
});

test('CLINIC ISOLATION (API): Clinic A cannot read, edit, list or document Clinic B patients', async () => {
  const { A, B } = await setup();
  const b = (await request(app).post('/api/patients').set(...auth(B.token)).send(sample({ fullName: 'Secret B' }))).body;
  assert.equal((await request(app).get(`/api/patients/${b.id}`).set(...auth(A.token))).status, 404);
  assert.equal((await request(app).patch(`/api/patients/${b.id}`).set(...auth(A.token)).send({ fullName: 'Hacked' })).status, 404);
  assert.equal((await request(app).get(`/api/patients/${b.id}/document`).set(...auth(A.token))).status, 404);
  const list = await request(app).get('/api/patients').query({ search: 'Secret', clinic_id: B.clinic.id }).set(...auth(A.token)).set('x-clinic-id', B.clinic.id);
  assert.equal(list.body.total, 0);
  assert.equal((await request(app).get(`/api/patients/${b.id}`).set(...auth(B.token))).body.fullName, 'Secret B');
  assert.equal((await request(app).get('/api/patients/not-a-uuid').set(...auth(A.token))).status, 404);
});

test('CLINIC ISOLATION (database RLS): even raw SQL without a clinic filter only sees one clinic', async () => {
  const { A, B } = await setup();
  await request(app).post('/api/patients').set(...auth(A.token)).send(sample());
  await request(app).post('/api/patients').set(...auth(B.token)).send(sample());
  // app role, clinic A context, deliberately NO WHERE clause
  const rows = await withClinic(A.clinic.id, (db) => db.query('SELECT clinic_id FROM patients'));
  assert.ok(rows.rowCount >= 1);
  assert.ok(rows.rows.every((r) => r.clinic_id === A.clinic.id));
  // no clinic context at all => nothing
  assert.equal((await pool.query('SELECT 1 FROM patients')).rowCount, 0);
  // cannot insert into another clinic
  await assert.rejects(withClinic(A.clinic.id, (db) => db.query(
    `INSERT INTO patients(clinic_id,patient_code,full_name,phone,reported_issue) VALUES ($1,'PT-9','x','1234567','x')`, [B.clinic.id])));
});

test('app database role is not a superuser (RLS cannot be bypassed)', async () => {
  const r = await pool.query('SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
  assert.equal(r.rows[0].rolsuper, false);
  assert.equal(r.rows[0].rolbypassrls, false);
});

test('phone is optional; email is no longer accepted', async () => {
  const { A } = await setup();
  const noPhone = await request(app).post('/api/patients').set(...auth(A.token)).send({ fullName: 'No Phone', reportedIssue: 'Cough' });
  assert.equal(noPhone.status, 201);
  assert.equal(noPhone.body.phone, null);
  assert.ok(!('email' in noPhone.body));
  assert.equal((await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ phone: '' }))).status, 201);
  assert.equal((await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ phone: 'abc' }))).status, 400);
  assert.equal((await request(app).post('/api/patients').set(...auth(A.token)).send(sample({ email: 'a@b.com' }))).status, 400);
});

test('doctor permanently deletes a patient (row is gone from the database); others cannot', async () => {
  const { A, B, recA, workA } = await setup();
  const mk = async (token, name) => (await request(app).post('/api/patients').set(...auth(token)).send(sample({ fullName: name }))).body;
  const p = await mk(A.token, 'To Delete');
  const keep = await mk(A.token, 'To Keep');

  // not allowed: receptionist, worker, anonymous, another clinic's doctor
  assert.equal((await request(app).delete(`/api/patients/${p.id}`).set(...auth(recA.token))).status, 403);
  assert.equal((await request(app).delete(`/api/patients/${p.id}`).set(...auth(workA.token))).status, 403);
  assert.equal((await request(app).delete(`/api/patients/${p.id}`)).status, 401);
  assert.equal((await request(app).delete(`/api/patients/${p.id}`).set(...auth(B.token))).status, 404);
  assert.equal((await request(app).get(`/api/patients/${p.id}`).set(...auth(A.token))).status, 200);   // still there

  assert.equal((await request(app).delete(`/api/patients/${p.id}`).set(...auth(A.token))).status, 204);
  assert.equal((await request(app).get(`/api/patients/${p.id}`).set(...auth(A.token))).status, 404);
  assert.equal((await request(app).get(`/api/patients/${p.id}/document`).set(...auth(A.token))).status, 404);
  assert.equal((await request(app).delete(`/api/patients/${p.id}`).set(...auth(A.token))).status, 404);   // already gone
  const gone = await withClinic(A.clinic.id, (db) => db.query('SELECT 1 FROM patients WHERE id=$1', [p.id]));
  assert.equal(gone.rowCount, 0);                                                                          // hard delete
  assert.equal((await request(app).get(`/api/patients/${keep.id}`).set(...auth(A.token))).status, 200);
  // numbering never reuses a deleted code
  const next = await mk(A.token, 'After Delete');
  assert.notEqual(next.patientCode, p.patientCode);
  // audit trail records the deletion without medical content
  const log = await pool.query(`SELECT metadata FROM audit_logs WHERE action='patient.delete' AND entity_id=$1`, [p.id]);
  assert.equal(log.rows[0].metadata.patientCode, p.patientCode);
});

test('patient names are saved with capital first letters (on create and on edit)', async () => {
  const admin = await superAdminToken();
  const { token } = await createClinicWithDoctor(admin, 'Caps');
  const H = ['Authorization', `Bearer ${token}`];
  const p = (await request(app).post('/api/patients').set(...H).send({ fullName: '  ravi   kumar ', reportedIssue: 'x' }).expect(201)).body;
  assert.equal(p.fullName, 'Ravi Kumar');
  const u = (await request(app).patch(`/api/patients/${p.id}`).set(...H).send({ fullName: 'r.k. sharma' }).expect(200)).body;
  assert.equal(u.fullName, 'R.K. Sharma');
});

test('patient list filters by a from–to date range (either end optional)', async () => {
  const admin = await superAdminToken();
  const { clinic, token } = await createClinicWithDoctor(admin, 'Range');
  const H = ['Authorization', `Bearer ${token}`];
  const days = { Jan5: '2026-01-05', Jan15: '2026-01-15', Feb1: '2026-02-01' };
  for (const [name, day] of Object.entries(days)) {
    const p = (await request(app).post('/api/patients').set(...H).send({ fullName: name, reportedIssue: 'x' }).expect(201)).body;
    await withClinic(clinic.id, (db) => db.query('UPDATE patients SET registration_date=$2 WHERE id=$1', [p.id, day]));
  }
  const names = async (qs) => (await request(app).get(`/api/patients?${qs}`).set(...H).expect(200)).body.items.map((p) => p.fullName).sort();
  assert.deepEqual(await names('from=2026-01-01&to=2026-01-31'), ['Jan15', 'Jan5']);
  assert.deepEqual(await names('from=2026-01-10'), ['Feb1', 'Jan15']);
  assert.deepEqual(await names('to=2026-01-10'), ['Jan5']);
  assert.deepEqual(await names('from=2026-01-15&to=2026-01-15'), ['Jan15']);
  assert.deepEqual(await names('date=2026-02-01'), ['Feb1']);
  assert.equal((await request(app).get('/api/patients?from=15-01-2026').set(...H)).status, 400);
});
