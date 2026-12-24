// Every function takes a clinic-scoped transaction client (see withClinic) AND the clinicId.
// Row-level security is the backstop; the explicit clinic_id filters are the first line.
const COLS = `id, patient_code, full_name, date_of_birth, age, gender, phone, address,
              registration_date, reported_issue, notes, status, created_at, updated_at`;

export async function nextCode(db, clinicId) {
  const { rows } = await db.query(
    `INSERT INTO patient_sequences(clinic_id, next_value) VALUES ($1, 1001)
     ON CONFLICT (clinic_id) DO UPDATE SET next_value = patient_sequences.next_value + 1
     RETURNING next_value`, [clinicId]);
  return `PT-${rows[0].next_value}`;
}

export async function insert(db, clinicId, userId, code, p) {
  return (await db.query(
    `INSERT INTO patients(clinic_id, patient_code, full_name, date_of_birth, age, gender, phone, address,
                          reported_issue, notes, status, created_by, registration_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, (now() AT TIME ZONE 'Asia/Kolkata')::date) RETURNING ${COLS}`,
    [clinicId, code, p.fullName, p.dateOfBirth ?? null, p.age ?? null, p.gender ?? null, p.phone ?? null,
     p.address ?? null, p.reportedIssue, p.notes ?? null, p.status, userId])).rows[0];
}

// "Document saved" = the latest case-history entry (visit) or free-text Word note for the patient.
const DOC_AT = '(SELECT GREATEST((SELECT n.updated_at FROM patient_word_notes n WHERE n.patient_id = patients.id), (SELECT max(v.updated_at) FROM visits v WHERE v.patient_id = patients.id)))';
const DOC_DAY = `(${DOC_AT} AT TIME ZONE 'Asia/Kolkata')::date`;

// date (or a from–to range, either end optional): patients registered in it, plus (doctors only, withDocs) patients whose Word document was saved that day.
export async function list(db, clinicId, { search, status, date, from, to, withDocs = false, searchIssue = true, limit, offset }) {
  const where = ['clinic_id = $1', 'deleted_at IS NULL'];
  const params = [clinicId];
  if (status) { params.push(status); where.push(`status = $${params.length}`); }
  if (search) {
    params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    const n = params.length;
    where.push(`(full_name ILIKE $${n} OR patient_code ILIKE $${n} OR phone ILIKE $${n}${searchIssue ? ` OR reported_issue ILIKE $${n}` : ''})`);
  }
  let order = 'registration_date DESC, created_at DESC';
  const lo = from ?? date, hi = to ?? date;
  if (lo || hi) {
    const loN = lo ? params.push(lo) : 0;
    const hiN = hi ? params.push(hi) : 0;
    const inRange = (col) => [loN && `${col} >= $${loN}`, hiN && `${col} <= $${hiN}`].filter(Boolean).join(' AND ');
    const docIn = `(${inRange(DOC_DAY)})`;
    where.push(withDocs ? `(${inRange('registration_date')} OR ${docIn})` : inRange('registration_date'));
    if (withDocs) order = `${docIn} DESC NULLS LAST, ${DOC_AT} DESC NULLS LAST, registration_date DESC, created_at DESC`;
  }
  const w = where.join(' AND ');
  const total = (await db.query(`SELECT count(*)::int AS n FROM patients WHERE ${w}`, params)).rows[0].n;
  params.push(limit, offset);
  const rows = (await db.query(
    `SELECT ${COLS}${withDocs ? `, ${DOC_AT} AS document_saved_at` : ''} FROM patients WHERE ${w} ORDER BY ${order}
     LIMIT $${params.length - 1} OFFSET $${params.length}`, params)).rows;
  return { rows, total };
}

export async function findById(db, clinicId, id) {
  return (await db.query(`SELECT ${COLS} FROM patients WHERE clinic_id=$1 AND id=$2 AND deleted_at IS NULL`, [clinicId, id])).rows[0];
}

const COLUMN_FOR = { fullName: 'full_name', dateOfBirth: 'date_of_birth', age: 'age', gender: 'gender', phone: 'phone',
  address: 'address', reportedIssue: 'reported_issue', notes: 'notes', status: 'status' };

export async function update(db, clinicId, id, changes) {
  const keys = Object.keys(changes);
  const sets = keys.map((k, i) => `${COLUMN_FOR[k]} = $${i + 3}`);
  return (await db.query(
    `UPDATE patients SET ${sets.join(', ')}, updated_at = now()
      WHERE clinic_id=$1 AND id=$2 AND deleted_at IS NULL RETURNING ${COLS}`,
    [clinicId, id, ...keys.map((k) => changes[k])])).rows[0];
}

// Permanent delete (the doctor asked for the record to be removed from the database).
export async function remove(db, clinicId, id) {
  return (await db.query('DELETE FROM patients WHERE clinic_id=$1 AND id=$2 RETURNING id, patient_code', [clinicId, id])).rows[0];
}

export const getWordNote = async (db, clinicId, patientId) =>
  (await db.query(
    `SELECT n.content, n.updated_at, u.full_name AS updated_by_name
       FROM patient_word_notes n LEFT JOIN users u ON u.id = n.updated_by
      WHERE n.clinic_id=$1 AND n.patient_id=$2`, [clinicId, patientId])).rows[0];

export const saveWordNote = async (db, clinicId, patientId, userId, content) =>
  (await db.query(
    `INSERT INTO patient_word_notes(patient_id, clinic_id, content, updated_by, updated_at)
     VALUES ($2,$1,$3,$4,now())
     ON CONFLICT (patient_id) DO UPDATE SET content=EXCLUDED.content, updated_by=EXCLUDED.updated_by, updated_at=now()
     RETURNING content, updated_at`, [clinicId, patientId, content, userId])).rows[0];
