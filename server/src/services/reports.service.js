import { withClinic } from '../database/pool.js';
import * as repo from '../repositories/reports.repo.js';
import * as audit from '../repositories/audit.repo.js';

const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);
// A date column is read back as local midnight; format from local parts to avoid a day shift.
const ymd = (d) => (d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : iso(d));

export async function summary(auth) {
  const { p, staff } = await withClinic(auth.clinicId, (db) => repo.summary(db, auth.clinicId));
  return {
    totalPatients: p.total, newThisMonth: p.new_this_month, activeStaff: staff,
    statusCounts: { Active: p.active, 'Follow-up': p.follow_up, Inactive: p.inactive },
  };
}

export const monthly = (auth, months) => withClinic(auth.clinicId, (db) => repo.monthlyRegistrations(db, auth.clinicId, months));

export async function registrations(auth, f) {
  const { items, monthTotal } = await withClinic(auth.clinicId, (db) => repo.registrations(db, auth.clinicId, f));
  return {
    month: f.month ?? null, monthTotal, count: items.length,
    items: items.map((r) => ({ id: r.id, patientCode: r.patient_code, fullName: r.full_name, age: r.age, gender: r.gender,
      phone: r.phone, registrationDate: ymd(r.registration_date), status: r.status })),
  };
}

// Spreadsheet formula injection guard: cells starting with = + - @ are prefixed with a quote.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
};

export async function exportCsv(auth, f, ip) {
  const data = await registrations(auth, f);
  const rows = [['Patient ID', 'Patient', 'Age', 'Gender', 'Phone', 'Registration date', 'Status'],
    ...data.items.map((p) => [p.patientCode, p.fullName, p.age ?? '', p.gender ?? '', p.phone ?? '', p.registrationDate, p.status])];
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'report.export', entity: 'report', metadata: { rows: data.items.length, month: f.month ?? 'all' }, ip });
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
