// All functions take a clinic-scoped transaction client (withClinic) plus clinicId.
// Every book of the clinic that is switched on and fully processed.
export const activeDocuments = async (db, clinicId) =>
  (await db.query(`SELECT id, name, version, page_count, created_at FROM reference_documents
                    WHERE clinic_id=$1 AND is_active AND status='ready' ORDER BY created_at`, [clinicId])).rows;

export const listDocuments = async (db, clinicId) => {
  // A run that never finished (server restarted mid-way) is shown as failed instead of "processing" forever.
  await db.query(`UPDATE reference_documents SET status='failed', error='Processing was interrupted. Please upload the file again.'
                   WHERE clinic_id=$1 AND status='processing' AND created_at < now() - interval '30 minutes'`, [clinicId]);
  return (await db.query(`SELECT id, name, page_count, status, error, is_active, unreadable_pages, size_bytes, created_at
                            FROM reference_documents WHERE clinic_id=$1 ORDER BY created_at DESC`, [clinicId])).rows;
};

// documentIds: array of reference_documents ids
export const chunkStats = async (db, clinicId, documentIds) =>
  (await db.query(`SELECT count(*)::int AS chunks, count(e.chunk_id)::int AS embedded
                     FROM document_chunks c LEFT JOIN document_embeddings e ON e.chunk_id = c.id
                    WHERE c.clinic_id=$1 AND c.document_id = ANY($2::uuid[])`, [clinicId, documentIds])).rows[0];

export const ftsSearch = async (db, clinicId, documentIds, query, limit) =>
  (await db.query(
    `SELECT c.id, c.document_id, c.page_start, c.page_end, c.content, ts_rank_cd(c.tsv, q) AS rank
       FROM document_chunks c, websearch_to_tsquery('english', $3) q
      WHERE c.clinic_id=$1 AND c.document_id = ANY($2::uuid[]) AND c.tsv @@ q
      ORDER BY rank DESC LIMIT $4`, [clinicId, documentIds, query, limit])).rows;

// OR-style fallback: any of the terms (websearch is AND by default and can be too strict).
export const ftsAnySearch = async (db, clinicId, documentIds, terms, limit) => {
  if (!terms.length) return [];
  return (await db.query(
    `SELECT c.id, c.document_id, c.page_start, c.page_end, c.content, ts_rank_cd(c.tsv, q) AS rank
       FROM document_chunks c, to_tsquery('english', $3) q
      WHERE c.clinic_id=$1 AND c.document_id = ANY($2::uuid[]) AND c.tsv @@ q
      ORDER BY rank DESC LIMIT $4`, [clinicId, documentIds, terms.join(' | '), limit])).rows;
};

export const loadEmbeddings = async (db, clinicId, documentId) =>
  (await db.query(
    `SELECT e.chunk_id, e.embedding, c.page_start, c.page_end, c.content
       FROM document_embeddings e JOIN document_chunks c ON c.id = e.chunk_id
      WHERE e.clinic_id=$1 AND c.document_id=$2`, [clinicId, documentId])).rows;

export const createSession = async (db, clinicId, userId, title) =>
  (await db.query('INSERT INTO ai_chat_sessions(clinic_id,user_id,title) VALUES ($1,$2,$3) RETURNING id, title, created_at, updated_at',
    [clinicId, userId, title])).rows[0];

export const findSession = async (db, clinicId, userId, id) =>
  (await db.query('SELECT id, title FROM ai_chat_sessions WHERE clinic_id=$1 AND user_id=$2 AND id=$3', [clinicId, userId, id])).rows[0];

export const deleteSession = async (db, clinicId, userId, id) =>
  (await db.query('DELETE FROM ai_chat_sessions WHERE clinic_id=$1 AND user_id=$2 AND id=$3', [clinicId, userId, id])).rowCount;

export const renameSession = (db, clinicId, id, title) =>
  db.query('UPDATE ai_chat_sessions SET title=$3 WHERE clinic_id=$1 AND id=$2', [clinicId, id, title]);

export const listSessions = async (db, clinicId, userId) =>
  (await db.query('SELECT id, title, created_at, updated_at FROM ai_chat_sessions WHERE clinic_id=$1 AND user_id=$2 ORDER BY updated_at DESC LIMIT 50',
    [clinicId, userId])).rows;

export const addMessage = async (db, clinicId, sessionId, role, content, sources = [], mode = null) => {
  await db.query('UPDATE ai_chat_sessions SET updated_at = now() WHERE id=$1 AND clinic_id=$2', [sessionId, clinicId]);
  return (await db.query(
    `INSERT INTO ai_chat_messages(session_id, clinic_id, role, content, sources, mode)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, role, content, sources, mode, created_at`,
    [sessionId, clinicId, role, content, JSON.stringify(sources), mode])).rows[0];
};

export const messages = async (db, clinicId, sessionId, limit = 200) =>
  (await db.query(
    `SELECT id, role, content, sources, mode, created_at FROM (
       SELECT * FROM ai_chat_messages WHERE clinic_id=$1 AND session_id=$2 ORDER BY created_at DESC, id LIMIT $3) m
      ORDER BY created_at ASC`, [clinicId, sessionId, limit])).rows;

// Every word (as stored by full-text search) in the given books, with how many passages contain it.
export const vocabulary = async (db, clinicId, documentIds) =>
  (await db.query(
    `SELECT word, ndoc FROM ts_stat($q$SELECT tsv FROM document_chunks WHERE clinic_id = '$q$ || $1::text || $q$' AND document_id = ANY('$q$ || $2::text || $q$'::uuid[])$q$)
      WHERE length(word) BETWEEN 3 AND 30 AND word ~ '^[a-z]+$'`, [clinicId, `{${documentIds.join(',')}}`])).rows;

// How many passages contain this term (used to tell distinctive words from common ones).
export const termFrequency = async (db, clinicId, documentIds, word) =>
  (await db.query(
    `SELECT count(*)::int AS n FROM document_chunks c, plainto_tsquery('english', $3) q
      WHERE c.clinic_id=$1 AND c.document_id = ANY($2::uuid[]) AND c.tsv @@ q`, [clinicId, documentIds, word])).rows[0].n;
