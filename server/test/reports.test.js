import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { pool, withClinic } from '../src/database/pool.js';
import { app, superAdminToken, createClinicWithDoctor, addMember } from '../test-utils/helpers.js';

after(() => pool.end());
const auth = (t) => ['Authorization', `Bearer ${t}`];
const get = (token, url, q) => request(app).get(url).query(q ?? {}).set(...auth(token));

let n = 9000;
// Inserts a patient with an explicit registration date (relative to today, in months back).
async function addPatient(clinicId, { name, monthsAgo = 0, status = 'Active' }) {
  const code = `PT-${n++}`;
  await withClinic(clinicId, (db) => db.query(
    `INSERT INTO patients(clinic_id, patient_code, full_name, phone, reported_issue, status, registration_date)
     VALUES ($1,$2,$3,'9876543210','issue',$4, (date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata')::date) - ($5 || ' months')::interval + interval '4 days')::date)`,
    [clinicId, code, name, status, String(monthsAgo)]));
}
const monthKey = (monthsAgo) => { const d = new Date(); d.setMonth(d.getMonth() - monthsAgo, 15); return d.toISOString().slice(0, 7); };

async function setup() {
  const admin = await superAdminToken();
  const A = await createClinicWithDoctor(admin, 'A');
  const B = await createClinicWithDoctor(admin, 'B');
  const recA = await addMember(A.clinic.id, 'receptionist');
  const workA = await addMember(A.clinic.id, 'worker');
  await addPatient(A.clinic.id, { name: 'Now One' });
  await addPatient(A.clinic.id, { name: 'Now Two', status: 'Follow-up' });
  await addPatient(A.clinic.id, { name: 'Last Month', monthsAgo: 1 });
  await addPatient(A.clinic.id, { name: 'Old Inactive', monthsAgo: 3, status: 'Inactive' });
  await addPatient(B.clinic.id, { name: 'Other Clinic Patient' });
  return { A, B, recA, workA };
}

test('reports are doctor-only on every endpoint', async () => {
  const { recA, workA } = await setup();
  for (const t of [recA.token, workA.token])
    for (const url of ['/api/reports/summary', '/api/reports/monthly', '/api/reports/patient-registrations', '/api/reports/patient-registrations/export'])
      assert.equal((await get(t, url)).status, 403, url);
  assert.equal((await request(app).get('/api/reports/summary')).status, 401);
});

test('summary: totals, new this month, status distribution, active staff (own clinic only)', async () => {
  const { A, B } = await setup();
  const s = (await get(A.token, '/api/reports/summary')).body;
  assert.equal(s.totalPatients, 4);
  assert.equal(s.newThisMonth, 2);
  assert.deepEqual(s.statusCounts, { Active: 2, 'Follow-up': 1, Inactive: 1 });
  assert.equal(s.activeStaff, 2);                                   // receptionist + worker
  const sb = (await get(B.token, '/api/reports/summary')).body;
  assert.equal(sb.totalPatients, 1);
  assert.equal(sb.activeStaff, 0);
});

test('monthly registrations are zero-filled and use registration dates only', async () => {
  const { A } = await setup();
  const m = (await get(A.token, '/api/reports/monthly', { months: 6 })).body;
  assert.equal(m.length, 6);
  const by = Object.fromEntries(m.map((x) => [x.month, x.registrations]));
  assert.equal(by[monthKey(0)], 2);
  assert.equal(by[monthKey(1)], 1);
  assert.equal(by[monthKey(2)], 0);
  assert.equal(by[monthKey(3)], 1);
  assert.equal((await get(A.token, '/api/reports/monthly', { months: 99 })).status, 400);
});

test('month filter: count and records update; status and search filters combine', async () => {
  const { A } = await setup();
  const cur = (await get(A.token, '/api/reports/patient-registrations', { month: monthKey(0) })).body;
  assert.equal(cur.monthTotal, 2);
  assert.deepEqual(cur.items.map((p) => p.fullName).sort(), ['Now One', 'Now Two']);
  const fu = (await get(A.token, '/api/reports/patient-registrations', { month: monthKey(0), status: 'Follow-up' })).body;
  assert.equal(fu.count, 1);
  assert.equal(fu.monthTotal, 2);                                    // headline stays "registered that month"
  const srch = (await get(A.token, '/api/reports/patient-registrations', { month: monthKey(0), search: 'two' })).body;
  assert.equal(srch.items[0].fullName, 'Now Two');
  assert.equal((await get(A.token, '/api/reports/patient-registrations', { month: monthKey(1) })).body.items[0].fullName, 'Last Month');
  assert.equal((await get(A.token, '/api/reports/patient-registrations')).body.count, 4);       // all months
  assert.equal((await get(A.token, '/api/reports/patient-registrations', { month: '2026-13' })).status, 400);
  assert.equal((await get(A.token, '/api/reports/patient-registrations', { month: monthKey(0), search: '%' })).body.count, 0);
});

test('CLINIC ISOLATION: clinic B never sees clinic A patients in reports or exports', async () => {
  const { A, B } = await setup();
  const rb = (await get(B.token, '/api/reports/patient-registrations')).body;
  assert.deepEqual(rb.items.map((p) => p.fullName), ['Other Clinic Patient']);
  const csv = (await get(B.token, '/api/reports/patient-registrations/export')).text;
  assert.ok(!csv.includes('Now One') && csv.includes('Other Clinic Patient'));
  assert.ok((await get(A.token, '/api/reports/patient-registrations/export')).text.includes('Now One'));
});

test('CSV export: headers, filtered rows, and spreadsheet-formula injection is neutralised', async () => {
  const { A } = await setup();
  await addPatient(A.clinic.id, { name: '=HYPERLINK("http://evil","x")' });
  const res = await get(A.token, '/api/reports/patient-registrations/export', { month: monthKey(0) });
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/csv/);
  assert.match(res.headers['content-disposition'], /attachment; filename="patient-registrations-/);
  const lines = res.text.replace('\ufeff', '').trim().split('\r\n');
  assert.equal(lines[0], '"Patient ID","Patient","Age","Gender","Phone","Registration date","Status"');
  assert.equal(lines.length, 1 + 3);
  assert.ok(lines.some((l) => l.includes(`"'=HYPERLINK(`)), 'formula cell is prefixed with a quote');
  assert.ok(!lines.some((l) => l.includes(',"=HYPERLINK')));
});
