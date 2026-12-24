import { withClinic } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import { can } from '../config/permissions.js';
import * as repo from '../repositories/patients.repo.js';
import * as clinics from '../repositories/clinics.repo.js';
import * as audit from '../repositories/audit.repo.js';
import * as visits from './visits.service.js';
import * as demo from './demo.service.js';

const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);

// Role-based projection. Receptionists get registration data only: no additional (medical) notes.
function present(row, role) {
  const base = {
    id: row.id, patientCode: row.patient_code, fullName: row.full_name, age: row.age,
    dateOfBirth: row.date_of_birth ? iso(row.date_of_birth) : null, gender: row.gender, phone: row.phone,
    address: row.address, registrationDate: iso(row.registration_date),
    status: row.status, createdAt: row.created_at, updatedAt: row.updated_at,
  };
  const withIssue = can(role, 'patient:read_issue') ? { ...base, reportedIssue: row.reported_issue } : base;   // workers never get the issue
  return can(role, 'patient:read_medical') ? { ...withIssue, notes: row.notes, documentSavedAt: row.document_saved_at ?? null } : withIssue;
}

const RECEPTION_EDITABLE = new Set(['fullName', 'age', 'dateOfBirth', 'gender', 'phone', 'address']);

export async function create(auth, input, ip) {
  const data = { ...input };
  if (!can(auth.role, 'patient:read_medical')) delete data.notes;       // doctor-only field
  const row = await withClinic(auth.clinicId, async (db) => {
    await demo.assertCanAddPatient(db, auth.clinicId);   // free demo: limited number of patients
    const code = await repo.nextCode(db, auth.clinicId);
    return repo.insert(db, auth.clinicId, auth.userId, code, data);
  });
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'patient.create', entity: 'patient', entityId: row.id, ip });
  return present(row, auth.role);
}

export async function list(auth, q) {
  const { rows, total } = await withClinic(auth.clinicId, (db) =>
    repo.list(db, auth.clinicId, { search: q.search, status: q.status, date: q.date, from: q.from, to: q.to, withDocs: can(auth.role, 'patient:read_medical'), searchIssue: can(auth.role, 'patient:read_issue'), limit: q.pageSize, offset: (q.page - 1) * q.pageSize }));
  return { items: rows.map((r) => present(r, auth.role)), total, page: q.page, pageSize: q.pageSize };
}

export async function get(auth, id) {
  const row = await withClinic(auth.clinicId, (db) => repo.findById(db, auth.clinicId, id));
  if (!row) throw new HttpError(404, 'Patient not found');
  return present(row, auth.role);
}

export async function update(auth, id, changes, ip) {
  if (!can(auth.role, 'patient:read_medical')) {
    const forbidden = Object.keys(changes).filter((k) => !RECEPTION_EDITABLE.has(k));
    if (forbidden.length) throw new HttpError(403, 'You cannot edit these fields');
  }
  const row = await withClinic(auth.clinicId, (db) => repo.update(db, auth.clinicId, id, changes));
  if (!row) throw new HttpError(404, 'Patient not found');
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'patient.update', entity: 'patient', entityId: id,
    metadata: { fields: Object.keys(changes) }, ip });
  return present(row, auth.role);
}

// Doctor-only: everything needed for the in-app Word-style record. Visits arrive in Phase 4.
export async function document(auth, id, ip) {
  const [patient, clinic, visitList] = await Promise.all([get(auth, id), clinics.findById(auth.clinicId), visits.list(auth, id)]);
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'patient.view_document', entity: 'patient', entityId: id, ip });
  return {
    generatedAt: new Date().toISOString(),
    clinic: { name: clinic.name, phone: clinic.phone, email: clinic.email, address: clinic.address, letterhead: clinic.letterhead },
    patient,
    visits: visitList,   // latest first
  };
}

export async function remove(auth, id, ip) {
  const row = await withClinic(auth.clinicId, (db) => repo.remove(db, auth.clinicId, id));
  if (!row) throw new HttpError(404, 'Patient not found');
  // The audit trail keeps only the id/code (no medical content) so deletions stay accountable.
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'patient.delete', entity: 'patient', entityId: id,
    metadata: { patientCode: row.patient_code }, ip });
}

// Doctor-only free-form Word document. Content is never written to logs or the audit trail.
export async function getWordNote(auth, id) {
  const patient = await get(auth, id);
  const note = await withClinic(auth.clinicId, (db) => repo.getWordNote(db, auth.clinicId, id));
  return {
    patient: { id: patient.id, fullName: patient.fullName, patientCode: patient.patientCode },
    content: note?.content ?? '', updatedAt: note?.updated_at ?? null, updatedBy: note?.updated_by_name ?? null,
  };
}

export async function saveWordNote(auth, id, content, ip) {
  await get(auth, id);   // 404 if the patient is not in this clinic
  const row = await withClinic(auth.clinicId, (db) => repo.saveWordNote(db, auth.clinicId, id, auth.userId, content));
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'patient.word_note_save', entity: 'patient', entityId: id, ip });
  return { content: row.content, updatedAt: row.updated_at };
}
