import { withClinic } from '../database/pool.js';
import { logger } from '../utils/logger.js';
import { embed, aiConfigured, embeddingModel, embedBatchSize } from './openai.js';
import { clearVectorCache } from './retrieval.js';

// Builds the "meaning" vectors for a book's passages, in the background, a small batch at a time
// (Gemini's free tier allows only a few requests a minute). Safe to call again: only passages
// without a vector are done, and one book is never processed twice at the same time.
const running = new Set();

export function embedInBackground(clinicId, docId) {
  if (!aiConfigured() || running.has(docId)) return;
  running.add(docId);
  setImmediate(() => embedMissing(clinicId, docId)
    .catch((e) => logger.warn('book embedding stopped', { docId, message: e.message }))
    .finally(() => running.delete(docId)));
}

async function embedMissing(clinicId, docId) {
  const model = embeddingModel();
  const todo = await withClinic(clinicId, async (db) => (await db.query(
    `SELECT c.id, c.content FROM document_chunks c LEFT JOIN document_embeddings e ON e.chunk_id = c.id
      WHERE c.document_id = $1 AND e.chunk_id IS NULL ORDER BY c.chunk_index`, [docId])).rows);
  if (!todo.length) return;
  logger.info('embedding book', { docId, passages: todo.length, model });
  const size = embedBatchSize();
  for (let i = 0; i < todo.length; i += size) {
    const part = todo.slice(i, i + size);
    const vecs = await embed(part.map((c) => c.content));
    const stillThere = await withClinic(clinicId, async (db) => {
      // the book may have been deleted meanwhile: stop quietly
      if (!(await db.query('SELECT 1 FROM reference_documents WHERE id = $1', [docId])).rowCount) return false;
      await db.query(
        `INSERT INTO document_embeddings(chunk_id, clinic_id, model, embedding)
         SELECT id, $1, $2, decode(hex, 'hex') FROM unnest($3::uuid[], $4::text[]) AS t(id, hex)
         ON CONFLICT (chunk_id) DO NOTHING`,
        [clinicId, model, part.map((c) => c.id), vecs.map((v) => Buffer.from(v.buffer).toString('hex'))]);
      return true;
    });
    if (!stillThere) return;
  }
  clearVectorCache();
  logger.info('book embedding finished', { docId, passages: todo.length });
}
