import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { pool, withClinic } from '../src/database/pool.js';
import { app, superAdminToken, createClinicWithDoctor, addMember } from '../test-utils/helpers.js';
import { todayIST } from '../src/validators/visits.js';

after(() => pool.end());
const auth = (t) => ['Authorization', `Bearer ${t}`];
const med = (o = {}) => ({ name: 'Arnica 30C', strength: '30C', dosage: '3 pills twice daily', instructions: 'Before food', ...o });

async function setup() {
  const admin = await superAdminToken();
  const A = await createClinicWithDoctor(admin, 'A');
  const B = await createClinicWithDoctor(admin, 'B');
  const recA = await addMember(A.clinic.id, 'receptionist');
  const workA = await addMember(A.clinic.id, 'worker');
  const mk = async (c) => (await request(app).post('/api/patients').set(...auth(c.token)).send({ fullName: 'Visit Patient', reportedIssue: 'Cough' })).body;
  return { A, B, recA, workA, pA: await mk(A), pB: await mk(B) };
}
const post = (t, pid, body) => request(app).post(`/api/patients/${pid}/visits`).set(...auth(t)).send(body);

test('visits are doctor-only (receptionist, worker, anonymous rejected)', async () => {
  const { A, recA, workA, pA } = await setup();
  for (const t of [recA.token, workA.token]) {
    assert.equal((await post(t, pA.id, { medicines: [med()] })).status, 403);
    assert.equal((await request(app).get(`/api/patients/${pA.id}/visits`).set(...auth(t))).status, 403);
  }
  assert.equal((await request(app).post(`/api/patients/${pA.id}/visits`).send({ medicines: [med()] })).status, 401);
  assert.equal((await post(A.token, pA.id, { medicines: [med()] })).status, 201);
});

test('doctor records a tablet name; visit defaults to today and keeps the medicine details', async () => {
  const { A, pA } = await setup();
  const r = await post(A.token, pA.id, { medicines: [med()] });
  assert.equal(r.status, 201);
  assert.equal(r.body.visitDate, todayIST());
  assert.equal(r.body.visitType, 'Consultation');
  assert.equal(r.body.medicines[0].name, 'Arnica 30C');
  assert.equal(r.body.medicines[0].dosage, '3 pills twice daily');
  assert.equal(r.body.createdBy, 'Dr Test');
});

test('validation: needs a medicine/symptoms/notes, a medicine name, and no future date or unknown fields', async () => {
  const { A, pA } = await setup();
  assert.equal((await post(A.token, pA.id, {})).status, 400);
  assert.equal((await post(A.token, pA.id, { medicines: [{ name: '' }] })).status, 400);
  assert.equal((await post(A.token, pA.id, { medicines: [med()], visitDate: '2999-01-01' })).status, 400);
  assert.equal((await post(A.token, pA.id, { medicines: [med()], clinic_id: 'x' })).status, 400);
  assert.equal((await post(A.token, pA.id, { symptoms: 'Cough only' })).status, 201);          // no medicine is fine
  assert.equal((await request(app).post('/api/patients/not-a-uuid/visits').set(...auth(A.token)).send({ medicines: [med()] })).status, 404);
});

test('history: new visits never overwrite old ones; latest first; edits keep a revision', async () => {
  const { A, pA } = await setup();
  const v1 = (await post(A.token, pA.id, { visitDate: '2026-01-10', medicines: [med({ name: 'Aconite' })] })).body;
  const v2 = (await post(A.token, pA.id, { visitDate: '2026-02-20', visitType: 'Follow-up', medicines: [med({ name: 'Belladonna' })] })).body;
  const list = (await request(app).get(`/api/patients/${pA.id}/visits`).set(...auth(A.token))).body;
  assert.deepEqual(list.map((v) => v.medicines[0].name), ['Belladonna', 'Aconite']);       // latest first
  assert.equal(list[1].id, v1.id);

  const edit = await request(app).patch(`/api/patients/${pA.id}/visits/${v2.id}`).set(...auth(A.token))
    .send({ medicines: [med({ name: 'Belladonna 200C' })], followUpDate: '2026-03-20' });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.medicines[0].name, 'Belladonna 200C');
  assert.equal(edit.body.followUpDate, '2026-03-20');
  const after = (await request(app).get(`/api/patients/${pA.id}/visits/${v1.id}`).set(...auth(A.token))).body;
  assert.equal(after.medicines[0].name, 'Aconite');                                       // the other visit is untouched
  const revs = await withClinic(A.clinic.id, (db) => db.query('SELECT snapshot FROM visit_revisions WHERE visit_id=$1', [v2.id]));
  assert.equal(revs.rowCount, 1);
  assert.equal(revs.rows[0].snapshot.medicines[0].name, 'Belladonna');                    // previous value preserved
  assert.equal((await request(app).patch(`/api/patients/${pA.id}/visits/${v2.id}`).set(...auth(A.token)).send({})).status, 400);
});

test('document includes visits, latest first', async () => {
  const { A, pA } = await setup();
  await post(A.token, pA.id, { visitDate: '2026-01-10', medicines: [med({ name: 'Old' })] });
  await post(A.token, pA.id, { visitDate: '2026-03-10', medicines: [med({ name: 'New' })] });
  const doc = (await request(app).get(`/api/patients/${pA.id}/document`).set(...auth(A.token))).body;
  assert.deepEqual(doc.visits.map((v) => v.medicines[0].name), ['New', 'Old']);
});

test('CLINIC ISOLATION: clinic B cannot read, add or edit visits of clinic A patients', async () => {
  const { A, B, pA } = await setup();
  const v = (await post(A.token, pA.id, { medicines: [med()] })).body;
  assert.equal((await request(app).get(`/api/patients/${pA.id}/visits`).set(...auth(B.token))).status, 404);
  assert.equal((await post(B.token, pA.id, { medicines: [med()] })).status, 404);
  assert.equal((await request(app).get(`/api/patients/${pA.id}/visits/${v.id}`).set(...auth(B.token))).status, 404);
  assert.equal((await request(app).patch(`/api/patients/${pA.id}/visits/${v.id}`).set(...auth(B.token)).send({ symptoms: 'x' })).status, 404);
  // raw SQL in clinic B's context sees none of A's visits
  const rows = await withClinic(B.clinic.id, (db) => db.query('SELECT id FROM visits WHERE id=$1', [v.id]));
  assert.equal(rows.rowCount, 0);
});

test('deleting a patient also removes their visits and medicines', async () => {
  const { A, pA } = await setup();
  const v = (await post(A.token, pA.id, { medicines: [med()] })).body;
  assert.equal((await request(app).delete(`/api/patients/${pA.id}`).set(...auth(A.token))).status, 204);
  const left = await withClinic(A.clinic.id, async (db) => ({
    visits: (await db.query('SELECT 1 FROM visits WHERE id=$1', [v.id])).rowCount,
    meds: (await db.query('SELECT 1 FROM visit_medicines WHERE visit_id=$1', [v.id])).rowCount,
  }));
  assert.deepEqual(left, { visits: 0, meds: 0 });
});
