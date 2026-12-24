import { query } from '../database/pool.js';

export const findByEmail = async (email) =>
  (await query('SELECT * FROM users WHERE email = $1', [email])).rows[0];

export const findByClerkId = async (clerkUserId) =>
  (await query('SELECT * FROM users WHERE clerk_user_id = $1', [clerkUserId])).rows[0];

export const linkClerk = (userId, clerkUserId) =>
  query('UPDATE users SET clerk_user_id = $2 WHERE id = $1', [userId, clerkUserId]);

export const findById = async (id) =>
  (await query('SELECT * FROM users WHERE id = $1', [id])).rows[0];

// Membership is always re-read from the DB so deactivation takes effect immediately.
export const findMembership = async (userId) =>
  (await query(
    `SELECT m.clinic_id, m.role, c.name AS clinic_name, c.plan, c.demo_expires_at
       FROM clinic_members m JOIN clinics c ON c.id = m.clinic_id
      WHERE m.user_id = $1 AND m.is_active AND c.is_active AND c.deleted_at IS NULL`, [userId])).rows[0];

export const create = async (db, { email, fullName, phone, passwordHash = null, isSuperAdmin = false }) =>
  (await db.query(
    `INSERT INTO users(email, full_name, phone, password_hash, is_super_admin)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`, [email, fullName, phone ?? null, passwordHash, isSuperAdmin])).rows[0];

export const addMember = (db, { clinicId, userId, role }) =>
  db.query('INSERT INTO clinic_members(clinic_id,user_id,role) VALUES ($1,$2,$3)', [clinicId, userId, role]);

export const setFullName = async (userId, fullName) =>
  (await query('UPDATE users SET full_name=$2, updated_at=now() WHERE id=$1 RETURNING *', [userId, fullName])).rows[0];

export const setPassword = (db, userId, hash) =>
  db.query('UPDATE users SET password_hash=$2, failed_logins=0, locked_until=NULL, updated_at=now() WHERE id=$1', [userId, hash]);

export const recordLoginFailure = (userId, lockMinutes, maxFails) =>
  query(`UPDATE users SET failed_logins = failed_logins + 1,
           locked_until = CASE WHEN failed_logins + 1 >= $3 THEN now() + ($2 || ' minutes')::interval ELSE locked_until END
         WHERE id = $1`, [userId, String(lockMinutes), maxFails]);

export const recordLoginSuccess = (userId) =>
  query('UPDATE users SET failed_logins=0, locked_until=NULL, last_login_at=now() WHERE id=$1', [userId]);
