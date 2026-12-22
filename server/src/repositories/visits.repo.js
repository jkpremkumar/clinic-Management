// All functions take a clinic-scoped transaction client (withClinic) plus clinicId.
const SELECT = `
  SELECT v.id, v.patient_id, v.visit_date, v.visit_type, v.symptoms, v.clinical_notes, v.follow_up_date, v.created_at, v.updated_at,
         u.full_name AS created_by_name,
         coalesce((SELECT json_agg(json_build_object('name', m.medicine_name, 'strength', m.strength, 'dosage', m.dosage,
                                                      'duration', m.duration, 'instructions', m.instructions,
                                                      'quantity', m.quantity, 'morning', m.morning, 'noon', m.noon, 'night', m.night) ORDER BY m.position)
                     FROM visit_medicines m WHERE m.visit_id = v.id), '[]'::json) AS medicines
    FROM visits v LEFT JOIN users u ON u.id = v.created_by`;

export const list = async (db, clinicId, patientId) =>
  (await db.query(`${SELECT} WHERE v.clinic_id=$1 AND v.patient_id=$2 ORDER BY v.visit_date DESC, v.created_at DESC`, [clinicId, patientId])).rows;

export const get = async (db, clinicId, patientId, id) =>
  (await db.query(`${SELECT} WHERE v.clinic_id=$1 AND v.patient_id=$2 AND v.id=$3`, [clinicId, patientId, id])).rows[0];

async function writeMedicines(db, clinicId, visitId, medicines) {
  for (const [i, m] of medicines.entries())
    await db.query(
      `INSERT INTO visit_medicines(clinic_id, visit_id, position, medicine_name, strength, dosage, duration, instructions, quantity, morning, noon, night)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [clinicId, visitId, i, m.name, m.strength ?? null, m.dosage ?? null, m.duration ?? null, m.instructions ?? null,
       m.quantity ?? null, m.morning ?? null, m.noon ?? null, m.night ?? null]);
}

export async function create(db, clinicId, patientId, userId, v, today) {
  const { id } = (await db.query(
    `INSERT INTO visits(clinic_id, patient_id, visit_date, visit_type, symptoms, clinical_notes, follow_up_date, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [clinicId, patientId, v.visitDate ?? today, v.visitType, v.symptoms ?? null, v.clinicalNotes ?? null, v.followUpDate ?? null, userId])).rows[0];
  await writeMedicines(db, clinicId, id, v.medicines);
  return get(db, clinicId, patientId, id);
}

const COLUMN_FOR = { visitDate: 'visit_date', visitType: 'visit_type', symptoms: 'symptoms', clinicalNotes: 'clinical_notes', followUpDate: 'follow_up_date' };

export async function update(db, clinicId, patientId, id, userId, changes) {
  const before = await get(db, clinicId, patientId, id);
  if (!before) return null;
  await db.query('INSERT INTO visit_revisions(clinic_id, visit_id, changed_by, snapshot) VALUES ($1,$2,$3,$4)', [clinicId, id, userId, JSON.stringify(before)]);
  const keys = Object.keys(changes).filter((k) => COLUMN_FOR[k]);
  if (keys.length) await db.query(
    `UPDATE visits SET ${keys.map((k, i) => `${COLUMN_FOR[k]} = $${i + 4}`).join(', ')}, updated_at = now() WHERE clinic_id=$1 AND patient_id=$2 AND id=$3`,
    [clinicId, patientId, id, ...keys.map((k) => changes[k] ?? null)]);
  if (changes.medicines) {
    await db.query('DELETE FROM visit_medicines WHERE visit_id=$1 AND clinic_id=$2', [id, clinicId]);
    await writeMedicines(db, clinicId, id, changes.medicines);
    await db.query('UPDATE visits SET updated_at = now() WHERE id=$1 AND clinic_id=$2', [id, clinicId]);
  }
  return get(db, clinicId, patientId, id);
}

export const revisions = async (db, clinicId, id) =>
  (await db.query('SELECT id, changed_at, snapshot FROM visit_revisions WHERE clinic_id=$1 AND visit_id=$2 ORDER BY id DESC', [clinicId, id])).rows;
