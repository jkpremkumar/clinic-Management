// Platform-owner CLI (not reachable by doctors/staff):
//   npm run ai:ingest -w server -- --clinic "ABC Homeopathy Clinic" --file "C:/path/book.pdf" [--name "Display name"]
// Re-running with the same file is a no-op (or finishes missing embeddings). A different file becomes
// version N+1 and replaces the active document only after it is fully processed.
import path from 'node:path';
import { pool, withClinic } from '../database/pool.js';
import { env } from '../config/env.js';
import { readPdf } from './pdf.js';
import { chunkPages } from './chunker.js';
import { embed, aiConfigured } from './openai.js';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const clinicArg = arg('clinic'); const file = arg('file');
if (!clinicArg || !file) { console.error('Usage: --clinic <name|id> --file <pdf> [--name <display name>]'); process.exit(1); }

const { rows: found } = await pool.query(
  `SELECT id, name FROM clinics WHERE deleted_at IS NULL AND (id::text = $1 OR name = $1)`, [clinicArg]);
if (found.length !== 1) { console.error(found.length ? 'Clinic name is ambiguous; use the clinic id' : 'Clinic not found'); process.exit(1); }
const clinic = found[0];

console.log(`Reading ${file} …`);
const pdf = await readPdf(file);
const name = arg('name') ?? path.basename(file);
console.log(`${pdf.pageCount} pages, ${pdf.needsOcr.length} image-only pages (OCR not run: ${pdf.needsOcr.slice(0, 12).join(', ')})`);

let doc = await withClinic(clinic.id, async (db) =>
  (await db.query('SELECT * FROM reference_documents WHERE clinic_id=$1 AND file_sha256=$2', [clinic.id, pdf.sha256])).rows[0]);

if (doc?.status === 'ready') console.log(`Already ingested as version ${doc.version}.`);
else {
  if (doc) await withClinic(clinic.id, (db) => db.query('DELETE FROM reference_documents WHERE id=$1', [doc.id])); // retry a failed run
  const chunks = chunkPages(pdf.pages);
  console.log(`${chunks.length} chunks`);
  doc = await withClinic(clinic.id, async (db) => {
    const v = (await db.query('SELECT coalesce(max(version),0)+1 AS v FROM reference_documents WHERE clinic_id=$1', [clinic.id])).rows[0].v;
    const d = (await db.query(
      `INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [clinic.id, name, pdf.sha256, v, pdf.pageCount])).rows[0];
    for (let i = 0; i < chunks.length; i += 200) {
      const part = chunks.slice(i, i + 200);
      await db.query(
        `INSERT INTO document_chunks(clinic_id, document_id, chunk_index, page_start, page_end, content)
         SELECT $1, $2, * FROM unnest($3::int[], $4::int[], $5::int[], $6::text[])`,
        [clinic.id, d.id, part.map((c) => c.chunkIndex), part.map((c) => c.pageStart), part.map((c) => c.pageEnd), part.map((c) => c.content)]);
    }
    return d;
  });
}

// Embeddings (needs OPENAI_API_KEY). Safe to re-run: only chunks without a vector are processed.
if (!aiConfigured()) console.log('OPENAI_API_KEY not set: keyword search is ready; run again after adding the key to build semantic search.');
else {
  const todo = await withClinic(clinic.id, async (db) => (await db.query(
    `SELECT c.id, c.content FROM document_chunks c LEFT JOIN document_embeddings e ON e.chunk_id=c.id
      WHERE c.document_id=$1 AND e.chunk_id IS NULL ORDER BY c.chunk_index`, [doc.id])).rows);
  console.log(`${todo.length} chunks to embed with ${env.embeddingModel}`);
  for (let i = 0; i < todo.length; i += 64) {
    const part = todo.slice(i, i + 64);
    const vecs = await embed(part.map((c) => c.content));
    await withClinic(clinic.id, (db) => db.query(
      `INSERT INTO document_embeddings(chunk_id, clinic_id, model, embedding)
       SELECT id, $1, $2, decode(hex, 'hex') FROM unnest($3::uuid[], $4::text[]) AS t(id, hex)`,
      [clinic.id, env.embeddingModel, part.map((c) => c.id), vecs.map((v) => Buffer.from(v.buffer).toString('hex'))]));
    process.stdout.write(`\r  embedded ${Math.min(i + 64, todo.length)}/${todo.length}`);
  }
  console.log();
}

// Activate (atomic swap): the previous version stays until the new one is complete.
await withClinic(clinic.id, async (db) => {
  await db.query('UPDATE reference_documents SET is_active=false WHERE clinic_id=$1 AND id<>$2', [clinic.id, doc.id]);
  await db.query(`UPDATE reference_documents SET is_active=true, status='ready' WHERE id=$1`, [doc.id]);
});
console.log(`Done. "${name}" is the active reference document for ${clinic.name}.`);
await pool.end();
