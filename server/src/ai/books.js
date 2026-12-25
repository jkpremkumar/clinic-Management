// Reference books a clinic uploads itself. Each PDF is read, split into page-aware passages and stored in the
// clinic's own rows (searched with PostgreSQL full-text search, plus meaning-based search when an AI key is set).
import crypto from 'node:crypto';
import { withClinic } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';
import { readPdfBuffer } from './pdf.js';
import { chunkPages } from './chunker.js';
import * as audit from '../repositories/audit.repo.js';
import * as repo from '../repositories/ai.repo.js';
import { clearVectorCache, clearVocabCache } from './retrieval.js';
import { embedInBackground } from './embedBook.js';
import { demoBookLimit, limitError } from '../services/demo.service.js';

export const MAX_BOOKS = 5;
export const MAX_BYTES = 100 * 1024 * 1024;

const present = (d) => ({
  id: d.id, name: d.name, pages: d.page_count, status: d.status, error: d.error, active: d.is_active,
  unreadablePages: d.unreadable_pages, sizeBytes: d.size_bytes == null ? null : Number(d.size_bytes), createdAt: d.created_at,
});

// Books this server process is reading right now. A book left 'processing' that is not in here was being read
// when the server stopped or restarted: its file is gone, so it is marked failed and can simply be uploaded again.
const reading = new Set();
const INTERRUPTED = 'The upload was interrupted. Please upload this book again.';

export const listBooks = (auth) => withClinic(auth.clinicId, async (db) => {
  const rows = await repo.listDocuments(db, auth.clinicId);
  for (const d of rows) {
    if (d.status !== 'processing' || reading.has(d.id)) continue;
    await db.query(`UPDATE reference_documents SET status='failed', is_active=false, error=$2 WHERE id=$1 AND status='processing'`, [d.id, INTERRUPTED]);
    Object.assign(d, { status: 'failed', is_active: false, error: INTERRUPTED });
  }
  return rows;
}).then((rows) => rows.map(present));

// Registers the upload and starts reading it in the background; the caller gets the new row straight away.
export async function uploadBook(auth, { buffer, name }, ip) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-')
    throw new HttpError(400, 'Please choose a PDF file.');
  if (buffer.length > MAX_BYTES) throw new HttpError(413, 'This PDF is too large (limit 100 MB).');
  const sha = crypto.createHash('sha256').update(buffer).digest('hex');
  const display = String(name ?? '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 150) || 'Reference book.pdf';

  const row = await withClinic(auth.clinicId, async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [auth.clinicId]);   // one upload at a time per clinic
    const same = (await db.query('SELECT id, status FROM reference_documents WHERE clinic_id=$1 AND file_sha256=$2', [auth.clinicId, sha])).rows[0];
    if (same && same.status !== 'failed') throw new HttpError(409, 'This book has already been uploaded.');
    if (same) await db.query('DELETE FROM reference_documents WHERE id=$1', [same.id]);   // retry of a failed upload
    const count = (await db.query(`SELECT count(*)::int AS n FROM reference_documents WHERE clinic_id=$1 AND status<>'failed'`, [auth.clinicId])).rows[0].n;
    const demoMax = await demoBookLimit(db, auth.clinicId);   // free demo: fewer books
    if (demoMax !== null && count >= demoMax) throw limitError(`The free demo allows ${demoMax} reference books.`);
    if (count >= MAX_BOOKS) throw new HttpError(400, `You can keep up to ${MAX_BOOKS} books. Delete one first.`);
    const v = (await db.query('SELECT coalesce(max(version),0)+1 AS v FROM reference_documents WHERE clinic_id=$1', [auth.clinicId])).rows[0].v;
    return (await db.query(
      `INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count,status,is_active,size_bytes,uploaded_by)
       VALUES ($1,$2,$3,$4,0,'processing',false,$5,$6) RETURNING *`,
      [auth.clinicId, display, sha, v, buffer.length, auth.userId])).rows[0];
  });
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'ai.book_uploaded', entity: 'reference_document', entityId: row.id, ip });
  reading.add(row.id);
  setImmediate(() => processBook(auth.clinicId, row.id, buffer).finally(() => reading.delete(row.id)).catch((e) => logger.error('book processing crashed', { message: e.message })));
  return present(row);
}

async function processBook(clinicId, docId, buffer) {
  try {
    const pdf = await readPdfBuffer(buffer);
    const readable = pdf.pageCount - pdf.needsOcr.length;
    if (!pdf.pageCount || readable < Math.max(1, pdf.pageCount * 0.1)) throw new HttpError(422, 'This PDF has no readable text (it looks like scanned pictures of pages).');
    const chunks = chunkPages(pdf.pages);
    if (!chunks.length) throw new HttpError(422, 'No readable text was found in this PDF.');
    await withClinic(clinicId, async (db) => {
      for (let i = 0; i < chunks.length; i += 200) {
        const part = chunks.slice(i, i + 200);
        await db.query(
          `INSERT INTO document_chunks(clinic_id, document_id, chunk_index, page_start, page_end, content)
           SELECT $1, $2, * FROM unnest($3::int[], $4::int[], $5::int[], $6::text[])`,
          [clinicId, docId, part.map((c) => c.chunkIndex), part.map((c) => c.pageStart), part.map((c) => c.pageEnd), part.map((c) => c.content)]);
      }
      await db.query(`UPDATE reference_documents SET status='ready', is_active=true, page_count=$2, unreadable_pages=$3 WHERE id=$1`,
        [docId, pdf.pageCount, pdf.needsOcr.length]);
    });
    clearVectorCache(); clearVocabCache();
    embedInBackground(clinicId, docId);   // search-by-meaning, when an AI key is set
  } catch (e) {
    const message = e instanceof HttpError ? e.message : 'This PDF could not be read. It may be damaged or password-protected.';
    if (!(e instanceof HttpError)) logger.warn('book could not be read', { message: e.message });
    await withClinic(clinicId, (db) => db.query(
      `UPDATE reference_documents SET status='failed', is_active=false, error=$2 WHERE id=$1`, [docId, message])).catch(() => {});
  }
}

async function ownBook(db, auth, id) {
  const d = (await db.query('SELECT id, status FROM reference_documents WHERE clinic_id=$1 AND id=$2', [auth.clinicId, id])).rows[0];
  if (!d) throw new HttpError(404, 'Book not found');
  return d;
}

export async function setBookActive(auth, id, active) {
  const d = await withClinic(auth.clinicId, async (db) => {
    const b = await ownBook(db, auth, id);
    if (b.status !== 'ready') throw new HttpError(400, 'This book is not ready yet.');
    return (await db.query('UPDATE reference_documents SET is_active=$2 WHERE id=$1 RETURNING *', [id, active])).rows[0];
  });
  return present(d);
}

export async function deleteBook(auth, id, ip) {
  await withClinic(auth.clinicId, async (db) => {
    await ownBook(db, auth, id);
    await db.query('DELETE FROM reference_documents WHERE id=$1', [id]);   // passages and vectors cascade
  });
  clearVectorCache(); clearVocabCache();
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'ai.book_deleted', entity: 'reference_document', entityId: id, ip });
}
