import { query } from '../database/pool.js';

export const create = async (db, { name, phone, email, address }) =>
  (await db.query('INSERT INTO clinics(name,phone,email,address) VALUES ($1,$2,$3,$4) RETURNING *',
    [name, phone ?? null, email ?? null, address ?? null])).rows[0];

export const findById = async (id) =>
  (await query('SELECT * FROM clinics WHERE id=$1 AND deleted_at IS NULL', [id])).rows[0];

// Only the fields that were sent are changed; an empty value clears phone/email/address.
const CLINIC_COLUMNS = { name: 'name', phone: 'phone', email: 'email', address: 'address', letterhead: 'letterhead' };
export async function update(id, f) {
  const keys = Object.keys(CLINIC_COLUMNS).filter((k) => f[k] !== undefined);
  if (!keys.length) return findById(id);
  const sets = keys.map((k, i) => `${CLINIC_COLUMNS[k]} = $${i + 2}`).join(', ');
  return (await query(`UPDATE clinics SET ${sets}, updated_at=now() WHERE id=$1 AND deleted_at IS NULL RETURNING *`,
    [id, ...keys.map((k) => (f[k] === '' ? null : f[k]))])).rows[0];
}

export const setActive = async (id, isActive) =>
  (await query('UPDATE clinics SET is_active=$2, updated_at=now() WHERE id=$1 RETURNING *', [id, isActive])).rows[0];
