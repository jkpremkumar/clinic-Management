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

export async function list(db, clinicId, { search, status, searchIssue = true, limit, offset }) {
  const where = ['clinic_id = $1', 'deleted_at IS NULL'];
  const params = [clinicId];
  if (status) { params.push(status); where.push(`status = $${params.length}`); }
  if (search) {
    params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    const n = params.length;
    where.push(`(full_name ILIKE $${n} OR patient_code ILIKE $${n} OR phone ILIKE $${n}${searchIssue ? ` OR reported_issue ILIKE $${n}` : ''})`);
  }
  const w = where.join(' AND ');
  const total = (await db.query(`SELECT count(*)::int AS n FROM patients WHERE ${w}`, params)).rows[0].n;
  params.push(limit, offset);
  const rows = (await db.query(
    `SELECT ${COLS} FROM patients WHERE ${w} ORDER BY registration_date DESC, created_at DESC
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
