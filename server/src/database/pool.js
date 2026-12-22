import pg from 'pg';
import { env } from '../config/env.js';

// DATE columns (registration, birth, visit dates) are returned as plain 'YYYY-MM-DD' text.
// The default JS Date conversion shifts them by a day in time zones such as India (UTC+5:30).
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({ connectionString: env.databaseUrl, max: 10 });

export const query = (text, params) => pool.query(text, params);

// Runs fn inside a transaction scoped to one clinic. PostgreSQL row-level security
// uses app.clinic_id, so even a buggy query cannot read another clinic's rows.
export async function withClinic(clinicId, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.clinic_id', $1, true)", [clinicId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
