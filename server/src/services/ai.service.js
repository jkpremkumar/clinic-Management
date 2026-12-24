import { withClinic } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import * as repo from '../repositories/ai.repo.js';
import * as audit from '../repositories/audit.repo.js';
import { answerQuestion } from '../ai/rag.js';
import { aiConfigured } from '../ai/openai.js';
import { embedInBackground } from '../ai/embedBook.js';
import { NOT_FOUND } from '../ai/prompt.js';
import { smallTalk } from '../ai/smalltalk.js';
import { parseLanguage, translatePrompt } from '../ai/language.js';
import { chat as askModel } from '../ai/openai.js';
import * as demo from './demo.service.js';

const present = (m) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources ?? [], mode: m.mode, createdAt: m.created_at });

export async function status(auth) {
  return withClinic(auth.clinicId, async (db) => {
    const docs = await repo.activeDocuments(db, auth.clinicId);
    if (!docs.length) return { ready: false, aiConfigured: aiConfigured(), document: null, books: 0 };
    const s = await repo.chunkStats(db, auth.clinicId, docs.map((d) => d.id));
    // books not yet prepared for search-by-meaning (e.g. uploaded before the AI key was added): do it now
    if (aiConfigured() && s.embedded < s.chunks) for (const d of docs) embedInBackground(auth.clinicId, d.id);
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
  const chatty = smallTalk(message);
  const lang = parseLanguage(message);   // "tamil given", "drosera use in tamil"...
  if (lang.language && !lang.rest) {
    // only a language asked for: translate the previous answer (free, even in the demo)
    result = await translatePrevious(lang.language, ctx.history);
  } else if (chatty) {
    // "hi", "thanks", "who are you"...: a friendly reply, no book search
    result = { content: ctx.docs.length ? chatty : `${chatty}\n\nFirst, upload a reference book: open Reference books (the book icon above).`, sources: [], mode: 'chat' };
  } else if (!ctx.docs.length) {
    result = { content: 'No reference book has been uploaded for this clinic yet. Open Reference books (the book icon above) and upload a PDF to begin.', sources: [], mode: 'none' };
  } else if (!(await demo.useAiQuestion(auth.clinicId))) {
    result = { content: demo.aiLimitMessage(), sources: [], mode: 'limit' };   // free demo: questions used up
  } else {
    // a chat that began with "hi" is named after its first real question in the history list
    if (smallTalk(ctx.session.title) || parseLanguage(ctx.session.title).language)
      await withClinic(auth.clinicId, (db) => repo.renameSession(db, auth.clinicId, ctx.session.id, message.slice(0, 60)));
    result = await withClinic(auth.clinicId, (db) => answerQuestion(db, {
      clinicId: auth.clinicId, docs: ctx.docs, hasEmbeddings: ctx.hasEmbeddings, history: ctx.history,
      question: lang.language ? lang.rest : message, answerLanguage: lang.language,
    }));
  }

  // 3. persist the answer
  const saved = await withClinic(auth.clinicId, (db) => repo.addMessage(db, auth.clinicId, ctx.session.id, 'assistant', result.content, result.sources, result.mode));
  await audit.log({ clinicId: auth.clinicId, userId: auth.userId, action: 'ai.chat', entity: 'ai_session', entityId: ctx.session.id, ip, metadata: { found: result.content !== NOT_FOUND } });
  return { sessionId: ctx.session.id, title: ctx.session.title, message: present(saved) };
}

async function translatePrevious(language, history) {
  const prev = [...history].reverse().find((m) => m.role === 'assistant');
  if (!prev || prev.content === NOT_FOUND || /^No reference book/.test(prev.content))
    return { content: `Sure. Ask your question and I will answer in ${language}. You can also type it in ${language}.`, sources: [], mode: 'chat' };
  if (!aiConfigured()) return { content: 'Translation needs the AI model, which is not set up yet.', sources: [], mode: 'chat' };
  try {
    return { content: await askModel(translatePrompt(language, prev.content), { temperature: 0.1, maxTokens: 1200 }), sources: [], mode: 'translate' };
  } catch {
    return { content: 'Translation is busy right now. Please try again in a minute.', sources: [], mode: 'chat' };
  }
}

/** Deletes one of the doctor's own chats (and its messages). */
export async function deleteSession(auth, id) {
  const n = await withClinic(auth.clinicId, (db) => repo.deleteSession(db, auth.clinicId, auth.userId, id));
  if (!n) throw new HttpError(404, 'Chat session not found');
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
