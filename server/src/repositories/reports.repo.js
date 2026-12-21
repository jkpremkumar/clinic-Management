import { query } from '../database/pool.js';

// "Today" is evaluated in the clinic's timezone (India) so month boundaries match what staff see.
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";

export async function summary(db, clinicId) {
  const p = (await db.query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE registration_date >= date_trunc('month', ${TODAY}))::int AS new_this_month,
            count(*) FILTER (WHERE status = 'Active')::int AS active,
            count(*) FILTER (WHERE status = 'Follow-up')::int AS follow_up,
            count(*) FILTER (WHERE status = 'Inactive')::int AS inactive
       FROM patients WHERE clinic_id = $1 AND deleted_at IS NULL`, [clinicId])).rows[0];
  const staff = (await query(
    `SELECT count(*)::int AS n FROM clinic_members m JOIN users u ON u.id = m.user_id
      WHERE m.clinic_id = $1 AND m.is_active AND u.is_active AND m.role IN ('receptionist','worker')`, [clinicId])).rows[0].n;
  return { p, staff };
}

// New registrations per month for the last N months (zero-filled), by registration_date only.
export async function monthlyRegistrations(db, clinicId, months) {
  return (await db.query(
    `SELECT to_char(m, 'YYYY-MM') AS month, count(p.id)::int AS registrations
       FROM generate_series(date_trunc('month', ${TODAY}) - (($2::int - 1) || ' months')::interval,
                            date_trunc('month', ${TODAY}), interval '1 month') AS m
       LEFT JOIN patients p ON p.clinic_id = $1 AND p.deleted_at IS NULL
            AND p.registration_date >= m AND p.registration_date < m + interval '1 month'
      GROUP BY m ORDER BY m`, [clinicId, months])).rows;
}

function filters(clinicId, { month, status, search }) {
  const where = ['clinic_id = $1', 'deleted_at IS NULL'];
  const params = [clinicId];
  if (month) { params.push(`${month}-01`); where.push(`registration_date >= $${params.length}::date AND registration_date < $${params.length}::date + interval '1 month'`); }
  if (status) { params.push(status); where.push(`status = $${params.length}`); }
  if (search) { params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(full_name ILIKE $${params.length} OR patient_code ILIKE $${params.length})`); }
  return { where: where.join(' AND '), params };
}

export async function registrations(db, clinicId, f, limit = 500) {
  const { where, params } = filters(clinicId, f);
  const items = (await db.query(
    `SELECT id, patient_code, full_name, age, gender, phone, registration_date, status FROM patients
      WHERE ${where} ORDER BY registration_date DESC, created_at DESC LIMIT ${Number(limit)}`, params)).rows;
  // month total ignores the status/search filters, so the headline number is "registered in that month"
  const m = filters(clinicId, { month: f.month });
  const monthTotal = (await db.query(`SELECT count(*)::int AS n FROM patients WHERE ${m.where}`, m.params)).rows[0].n;
  return { items, monthTotal };
}
