import { chat, aiConfigured } from './openai.js';
import { remedyName } from './remedy.js';
import { NOT_FOUND, systemPrompt, userPrompt, condensePrompt } from './prompt.js';
import { retrieve, rawWords, coverage } from './retrieval.js';

const pagesLabel = (c) => (c.pageStart === c.pageEnd ? `${c.pageStart}` : `${c.pageStart}-${c.pageEnd}`);

function toSources(documentName, chunks) {
  const seen = new Set();
  return chunks.filter((c) => { const k = `${c.pageStart}-${c.pageEnd}`; return seen.has(k) ? false : seen.add(k); }).map((c) => ({
    document: documentName, pageStart: c.pageStart, pageEnd: c.pageEnd,
    excerpt: c.content.slice(0, 320) + (c.content.length > 320 ? '…' : ''),
    score: c.score != null ? Math.round(c.score * 100) / 100 : null,
  }));
}

export const stripCitations = (t) => t.replace(/\s*\[pp?\.\s*[\d,\s\-–]+\]/gi, '').replace(/ +([.,;:])/g, '$1').trim();

// The few sentences of a passage that mention the question's terms, trimmed to a short snippet.
export function bestSentences(content, query, maxChars) {
  const words = rawWords(query);
  const sents = content.match(/[^.!?]+[.!?]+/g) ?? [content];
  const scored = sents.map((s, i) => ({ s: s.trim(), i, n: words.filter((w) => s.toLowerCase().includes(w.slice(0, Math.max(4, w.length - 2)))).length }))
    .filter((x) => x.s.length > 25).sort((a, b) => b.n - a.n || a.i - b.i);
  const picked = [];
  let len = 0;
  for (const x of scored) { if (len + x.s.length > maxChars && picked.length) break; picked.push(x); len += x.s.length; }
  return picked.sort((a, b) => a.i - b.i).map((x) => x.s).join(' ').slice(0, maxChars + 120);
}

// Keep only chunks whose pages the answer actually cites (falls back to the top few).
export function citedChunks(answer, chunks) {
  const cited = new Set();
  for (const m of answer.matchAll(/\[pp?\.\s*([\d,\s\-–]+)\]/gi))
    for (const part of m[1].split(',')) {
      const [a, b] = part.split(/[-–]/).map((x) => parseInt(x, 10));
      if (!Number.isNaN(a)) for (let p = a; p <= (b === undefined || Number.isNaN(b) ? a : b) && p - a < 20; p++) cited.add(p);
    }
  const hit = chunks.filter((c) => [...cited].some((p) => p >= c.pageStart && p <= c.pageEnd));
  return hit.length ? hit : chunks.slice(0, 3);
}

/** db: clinic-scoped client. Returns { content, sources, mode }. */
export async function answerQuestion(db, { clinicId, doc, hasEmbeddings, question, history }) {
  const llm = aiConfigured();
  let query = question;
  if (llm && history.length) {
    try { query = (await chat(condensePrompt(history.slice(-6), question), { temperature: 0, maxTokens: 80 })) || question; } catch { /* fall back */ }
  }

  const { chunks, mode } = await retrieve(db, { clinicId, documentId: doc.id, query, hasEmbeddings: hasEmbeddings && llm });
  if (!chunks.length) return { content: NOT_FOUND, sources: [], mode: llm ? mode : 'keyword' };
  // Label each passage with the medicine whose page headers surround it (e.g. "Drosera").
  for (const c of chunks) c.remedy = await remedyName(db, clinicId, doc.id, c.pageStart);

  if (!llm) {
    // Show a passage only if the sentences picked from it themselves contain every key term of the question.
    const keys = rawWords(query);
    const good = chunks.slice(0, 4).map((c) => ({ c, t: bestSentences(c.content, query, 420) })).filter(({ t }) => t && coverage(query, t, keys) === 1).slice(0, 2);
    if (!good.length) return { content: NOT_FOUND, sources: [], mode: 'keyword' };
    const top = good.map((g) => g.c);
    const points = good.map(({ c, t }) => (c.remedy ? `**${c.remedy}:** ${t}` : t));
    return {
      content: points.map((p) => `- ${p}`).join('\n'),
      sources: toSources(doc.name, top), mode: 'keyword',
    };
  }

  const raw = await chat([
    { role: 'system', content: systemPrompt(doc.name) },
    ...history.slice(-4).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) })),
    { role: 'user', content: userPrompt(question, chunks) },
  ]);
  if (raw.includes(NOT_FOUND)) return { content: NOT_FOUND, sources: [], mode };
  // Page tags guide which sources to show; they are removed from the visible answer text.
  return { content: stripCitations(raw), sources: toSources(doc.name, citedChunks(raw, chunks)), mode };
}
