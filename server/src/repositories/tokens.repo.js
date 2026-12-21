import { query } from '../database/pool.js';

export const createRefresh = (userId, tokenHash, expiresAt) =>
  query('INSERT INTO refresh_tokens(user_id, token_hash, expires_at) VALUES ($1,$2,$3)', [userId, tokenHash, expiresAt]);

// Atomically revokes and returns the token row if still valid (rotation).
export const consumeRefresh = async (tokenHash) =>
  (await query(
    `UPDATE refresh_tokens SET revoked_at = now()
      WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at > now() RETURNING user_id`, [tokenHash])).rows[0];

export const revokeAllRefresh = (userId) =>
  query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);

export const createUserToken = (db, userId, purpose, tokenHash, expiresAt) =>
  db.query('INSERT INTO user_tokens(user_id,purpose,token_hash,expires_at) VALUES ($1,$2,$3,$4)', [userId, purpose, tokenHash, expiresAt]);

export const consumeUserToken = async (db, tokenHash) =>
  (await db.query(
    `UPDATE user_tokens SET used_at = now()
      WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [tokenHash])).rows[0];
