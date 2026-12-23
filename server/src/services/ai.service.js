import { withClinic } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import * as repo from '../repositories/ai.repo.js';
import * as audit from '../repositories/audit.repo.js';
import { answerQuestion } from '../ai/rag.js';
import { aiConfigured } from '../ai/openai.js';
import { NOT_FOUND } from '../ai/prompt.js';

const present = (m) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources ?? [], mode: m.mode, createdAt: m.created_at });

export async function status(auth) {
  return withClinic(auth.clinicId, async (db) => {
    const docs = await repo.activeDocuments(db, auth.clinicId);
    if (!docs.length) return { ready: false, aiConfigured: aiConfigured(), document: null, books: 0 };
    const s = await repo.chunkStats(db, auth.clinicId, docs.map((d) => d.id));
    return {
      ready: true, aiConfigured: aiConfigured(), semanticSearch: aiConfigured() && s.embedded > 0 && s.embedded === s.chunks, books: docs.length,
      document: { name: docs.length === 1 ? docs[0].name : `${docs.length} books`, pages: docs.reduce((n, d) => n + d.page_count, 0), version: docs[0].version },
    };
  });
}

export async function chat(auth, { sessionId, message }, ip) {
  // 1. resolve/create the session and load history (own sessions only)
  const ctx = await withClinic(auth.clinicId, async (db) => {
    const docs = await repo.activeDocuments(db, auth.clinicId);
    let session;
    if (sessionId) {
      session = await repo.findSession(db, auth.clinicId, auth.userId, sessionId);
      if (!session) throw new HttpError(404, 'Chat session not found');
    } else session = await repo.createSession(db, auth.clinicId, auth.userId, message.slice(0, 60));
    const history = (await repo.messages(db, auth.clinicId, session.id, 8)).map((m) => ({ role: m.role, content: m.content }));
    const userMsg = await repo.addMessage(db, auth.clinicId, session.id, 'user', message);
    const stats = docs.length ? await repo.chunkStats(db, auth.clinicId, docs.map((d) => d.id)) : null;
    return { docs, session, history, userMsg, hasEmbeddings: !!stats && stats.chunks > 0 && stats.embedded === stats.chunks };
  });

  // 2. answer (retrieval + generation)
  let result;
  if (!ctx.docs.length) {
    result = { content: 'No reference book has been uploaded for this clinic yet. Open Reference books (the book icon above) and upload a PDF to begin.', sources: [], mode: 'none' };
  } else {
    result = await withClinic(auth.clinicId, (db) => answerQuestion(db, {
      clinicId: auth.clinicId, docs: ctx.docs, hasEmbeddings: ctx.hasEmbeddings, question: message, history: ctx.history,
    }));
  }

  // 3. persist the answer
  const saved = await withClinic(auth.clinicId, (db) => repo.addMessage(db, auth.clinicId, ctx.session.id, 'assistant', result.content, result.sources, result.mode));
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'ai.chat', entity: 'ai_session', entityId: ctx.session.id, ip, metadata: { found: result.content !== NOT_FOUND } });
  return { sessionId: ctx.session.id, title: ctx.session.title, message: present(saved) };
}

export const listSessions = (auth) =>
  withClinic(auth.clinicId, (db) => repo.listSessions(db, auth.clinicId, auth.userId))
    .then((rows) => rows.map((s) => ({ id: s.id, title: s.title, createdAt: s.created_at, updatedAt: s.updated_at })));

export async function sessionMessages(auth, id) {
  return withClinic(auth.clinicId, async (db) => {
    if (!(await repo.findSession(db, auth.clinicId, auth.userId, id))) throw new HttpError(404, 'Chat session not found');
    return (await repo.messages(db, auth.clinicId, id)).map(present);
  });
}
