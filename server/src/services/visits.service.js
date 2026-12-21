import { withClinic } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import * as patients from '../repositories/patients.repo.js';
import * as repo from '../repositories/visits.repo.js';
import * as audit from '../repositories/audit.repo.js';
import { todayIST } from '../validators/visits.js';

const ymd = (d) => (d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : d);

export const present = (v) => ({
  id: v.id, patientId: v.patient_id, visitDate: ymd(v.visit_date), visitType: v.visit_type, symptoms: v.symptoms,
  clinicalNotes: v.clinical_notes, followUpDate: v.follow_up_date ? ymd(v.follow_up_date) : null,
  medicines: v.medicines, createdBy: v.created_by_name, createdAt: v.created_at, updatedAt: v.updated_at,
});

async function ensurePatient(db, auth, patientId) {
  if (!(await patients.findById(db, auth.clinicId, patientId))) throw new HttpError(404, 'Patient not found');
}

export const list = (auth, patientId) => withClinic(auth.clinicId, async (db) => {
  await ensurePatient(db, auth, patientId);
  return (await repo.list(db, auth.clinicId, patientId)).map(present);
});

export const get = (auth, patientId, id) => withClinic(auth.clinicId, async (db) => {
  await ensurePatient(db, auth, patientId);
  const v = await repo.get(db, auth.clinicId, patientId, id);
  if (!v) throw new HttpError(404, 'Visit not found');
  return present(v);
});

export async function create(auth, patientId, input, ip) {
  const v = await withClinic(auth.clinicId, async (db) => {
    await ensurePatient(db, auth, patientId);
    return repo.create(db, auth.clinicId, patientId, auth.userId, input, todayIST());
  });
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'visit.create', entity: 'visit', entityId: v.id, ip, metadata: { patientId } });
  return present(v);
}

export async function update(auth, patientId, id, changes, ip) {
  const v = await withClinic(auth.clinicId, async (db) => {
    await ensurePatient(db, auth, patientId);
    return repo.update(db, auth.clinicId, patientId, id, auth.userId, changes);
  });
  if (!v) throw new HttpError(404, 'Visit not found');
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'visit.update', entity: 'visit', entityId: id, ip, metadata: { patientId, fields: Object.keys(changes) } });
  return present(v);
}

export const forDocument = (auth, patientId) => list(auth, patientId);
