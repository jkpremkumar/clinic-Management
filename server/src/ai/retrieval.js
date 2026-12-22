import { env } from '../config/env.js';
import * as repo from '../repositories/ai.repo.js';
import { embed } from './openai.js';

const STOP = new Set('a an the of and or to in on for with is are was were be been what which who how does do did about from by as at this that these those it its can could would should tell me please explain describe give list summarise summarize use uses used usage case cases indication indications indicated work works good help helps find where there any some info information topic mention mentioned say says patient patients problem problems issue issues trouble suggest suggests suggested suggestion suggestions advise advice recommend recommended recommendation medicine medicines remedy remedies treatment treat best want need needs know much many get got take taking'.split(' '));
const RRF_K = 60;

// Per-process cache of decoded vectors, keyed by document id (a replaced PDF gets a new id).
const vectorCache = new Map();

async function vectorsFor(db, clinicId, documentId) {
  if (vectorCache.has(documentId)) return vectorCache.get(documentId);
  const rows = await repo.loadEmbeddings(db, clinicId, documentId);
  const items = rows.map((r) => {
    const v = new Float32Array(r.embedding.buffer.slice(r.embedding.byteOffset, r.embedding.byteOffset + r.embedding.byteLength));
    return { id: r.chunk_id, pageStart: r.page_start, pageEnd: r.page_end, content: r.content, vec: v };
  });
  vectorCache.set(documentId, items);
  if (vectorCache.size > 20) vectorCache.delete(vectorCache.keys().next().value);
  return items;
}
export const clearVectorCache = () => vectorCache.clear();

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const norm = (a) => Math.sqrt(dot(a, a));

export const rawWords = (q) => [...new Set(q.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/)
  .filter((w) => w.length > 2 && !STOP.has(w) && /^[a-z0-9-]+$/.test(w)))];
export const keywords = (q) => rawWords(q).map((w) => w.replace(/-/g, ' & '));

// Loose stem so 'bruises' matches 'bruised', 'injuries' matches 'injury'.
const stem = (w) => w.slice(0, Math.max(4, w.length - 2));
// Share of the question's key terms that appear in the passage (0-1).
export function coverage(query, content, onlyWords) {
  const words = onlyWords ?? rawWords(query);
  if (!words.length) return 0;
  const text = content.toLowerCase();
  return words.filter((w) => (w.length <= 4 ? new RegExp(`\\b${w}\\b`) : new RegExp(`\\b${stem(w)}`)).test(text)).length / words.length;
}

// Reciprocal-rank fusion of ranked id lists.
export function fuse(lists) {
  const score = new Map();
  for (const list of lists) list.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (RRF_K + i + 1)));
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id, s]) => ({ id, rrf: s }));
}

/**
 * Hybrid retrieval: semantic (embeddings, when available) + keyword (Postgres full text).
 * Returns { chunks, mode } where mode is 'hybrid' or 'keyword'.
 */
export async function retrieve(db, { clinicId, documentId, query, hasEmbeddings, topK = 8 }) {
  const byId = new Map();
  const lists = [];

  const fts = await repo.ftsSearch(db, clinicId, documentId, query, 20);
  const any = fts.length >= 5 ? [] : await repo.ftsAnySearch(db, clinicId, documentId, keywords(query), 20);
  const ftsRows = [...fts, ...any.filter((a) => !fts.some((f) => f.id === a.id))];
  for (const r of ftsRows) byId.set(r.id, { id: r.id, pageStart: r.page_start, pageEnd: r.page_end, content: r.content, keywordRank: Number(r.rank) });
  lists.push(ftsRows.map((r) => r.id));

  let mode = 'keyword';
  const cosine = new Map();
  if (hasEmbeddings) {
    const [qv] = await embed([query]);
    const qn = norm(qv);
    const all = await vectorsFor(db, clinicId, documentId);
    const scored = all.map((c) => ({ c, s: dot(qv, c.vec) / (qn * norm(c.vec) || 1) })).sort((a, b) => b.s - a.s).slice(0, 20);
    for (const { c, s } of scored) { cosine.set(c.id, s); if (!byId.has(c.id)) byId.set(c.id, { id: c.id, pageStart: c.pageStart, pageEnd: c.pageEnd, content: c.content }); }
    lists.push(scored.map((x) => x.c.id));
    // cosine for keyword-only hits too, so the relevance threshold applies to everything
    for (const r of ftsRows) if (!cosine.has(r.id)) { const c = all.find((x) => x.id === r.id); if (c) cosine.set(r.id, dot(qv, c.vec) / (qn * norm(c.vec) || 1)); }
    mode = 'hybrid';
  }

  let ranked = fuse(lists).map(({ id, rrf }) => ({ ...byId.get(id), rrf, score: cosine.get(id) ?? null }));
  // Relevance threshold
  if (mode === 'hybrid') ranked = ranked.filter((c) => (c.score ?? 0) >= env.aiMinScore);
  else {
    // keyword-only: a passage must contain the question's distinctive terms (e.g. the medicine name)
    // and most of the other key terms; best coverage first, then text-search rank.
    const words = rawWords(query);
    const total = Math.max(1, (await repo.chunkStats(db, clinicId, documentId)).chunks);
    const freq = await Promise.all(words.map((w) => repo.termFrequency(db, clinicId, documentId, w)));
    const known = words.filter((_, i) => freq[i] > 0);                       // words that exist in the book at all
    const distinctive = words.filter((_, i) => freq[i] > 0 && freq[i] / total <= 0.03);
    // Only answer when certain: if ANY key word of the question never occurs in the book, it is not about this book.
    if (!words.length || known.length < words.length) ranked = [];
    ranked = ranked
      .filter((c) => !distinctive.length || coverage(query, c.content, distinctive) === 1)
      .map((c) => ({ ...c, cov: coverage(query, c.content, known.length ? known : words) })).filter((c) => c.cov === 1)
      .sort((a, b) => b.cov - a.cov || (b.keywordRank ?? 0) - (a.keywordRank ?? 0));
  }
  return { chunks: ranked.slice(0, topK), mode };
}
