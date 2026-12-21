import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

// Runs as the database owner. The app itself connects as the restricted `clinic_app` role.
export async function migrate() {
  const pool = new pg.Pool({ connectionString: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL, max: 1 });
  try {
    const pw = process.env.APP_DB_PASSWORD;
    const role = (await pool.query("SELECT 1 FROM pg_roles WHERE rolname='clinic_app'")).rowCount;
    const lit = pw ? await pool.connect().then(async (c) => { const v = c.escapeLiteral(pw); c.release(); return v; }) : null;
    if (!role) await pool.query(pw ? `CREATE ROLE clinic_app LOGIN PASSWORD ${lit}` : 'CREATE ROLE clinic_app NOLOGIN');
    else if (pw) await pool.query(`ALTER ROLE clinic_app LOGIN PASSWORD ${lit}`);

    await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const applied = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(path.join(dir, file), 'utf8');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`);
      } finally { client.release(); }
    }
    console.log('migrations up to date');
  } finally { await pool.end(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrate().catch((e) => { console.error(e.message); process.exit(1); });
}
