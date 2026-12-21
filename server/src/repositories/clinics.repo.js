import { query } from '../database/pool.js';

export const create = async (db, { name, phone, email, address }) =>
  (await db.query('INSERT INTO clinics(name,phone,email,address) VALUES ($1,$2,$3,$4) RETURNING *',
    [name, phone ?? null, email ?? null, address ?? null])).rows[0];

export const findById = async (id) =>
  (await query('SELECT * FROM clinics WHERE id=$1 AND deleted_at IS NULL', [id])).rows[0];

export const update = async (id, f) =>
  (await query(
    `UPDATE clinics SET name=COALESCE($2,name), phone=COALESCE($3,phone), email=COALESCE($4,email),
            address=COALESCE($5,address), updated_at=now() WHERE id=$1 AND deleted_at IS NULL RETURNING *`,
    [id, f.name ?? null, f.phone ?? null, f.email ?? null, f.address ?? null])).rows[0];

export const setActive = async (id, isActive) =>
  (await query('UPDATE clinics SET is_active=$2, updated_at=now() WHERE id=$1 RETURNING *', [id, isActive])).rows[0];
