import { env } from '../config/env.js';
import * as repo from '../repositories/ai.repo.js';
import { embed, minScore } from './openai.js';

const STOP = new Set('a an the of and or to in on for with is are was were be been what which who how does do did about from by as at this that these those it its can could would should tell me please explain describe give list summarise summarize use uses used usage case cases indication indications indicated work works good help helps find where there any some info information topic mention mentioned say says patient patients problem problems issue issues trouble suggest suggests suggested suggestion suggestions advise advice recommend recommended recommendation medicine medicines remedy remedies treatment treat best want need needs know much many get got take taking right correct true wrong yes okay really sure isnt doesnt dont confirm check whether not never book books pdf document reference text page pages chapter written writes author doctor doctors'.split(' '));
const RRF_K = 60;

// Per-process cache of decoded vectors, keyed by document id (a replaced PDF gets a new id).
const vectorCache = new Map();

async function vectorsFor(db, clinicId, documentId) {
  if (vectorCache.has(documentId)) return vectorCache.get(documentId);
  const rows = await repo.loadEmbeddings(db, clinicId, documentId);
  const items = rows.map((r) => {
    const v = new Float32Array(r.embedding.buffer.slice(r.embedding.byteOffset, r.embedding.byteOffset + r.embedding.byteLength));
    return { id: r.chunk_id, documentId, pageStart: r.page_start, pageEnd: r.page_end, content: r.content, vec: v };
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

// ---- spelling: "fiver" -> "fever", "caugh" -> "cough" (only for words the books never contain) ----
const vocabCache = new Map();   // key: sorted document ids
async function vocabFor(db, clinicId, documentIds) {
  const key = [...documentIds].sort().join(',');
  if (!vocabCache.has(key)) {
    vocabCache.set(key, await repo.vocabulary(db, clinicId, documentIds));
    if (vocabCache.size > 20) vocabCache.delete(vocabCache.keys().next().value);
  }
  return vocabCache.get(key);
}
export const clearVocabCache = () => vocabCache.clear();

export function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Returns the question with misspelt key words replaced by the closest word in the clinic's books. */
export async function correctSpelling(db, clinicId, documentIds, query) {
  const words = rawWords(query);
  const unknown = [];
  for (const w of words) if (w.length >= 4 && /^[a-z]+$/.test(w) && !(await repo.termFrequency(db, clinicId, documentIds, w))) unknown.push(w);
  if (!unknown.length) return query;
  const vocab = await vocabFor(db, clinicId, documentIds);
  let fixed = query;
  for (const w of unknown) {
    const max = w.length >= 7 ? 2 : 1;
    let best = null;
    for (const v of vocab) {
      if (Math.abs(v.word.length - w.length) > max || v.word[0] !== w[0]) continue;   // same first letter: avoids wild guesses
      const d = editDistance(w, v.word, max);
      if (d <= max && (!best || d < best.d || (d === best.d && v.ndoc > best.ndoc))) best = { word: v.word, d, ndoc: v.ndoc };
    }
    if (best) fixed = fixed.replace(new RegExp(`\\b${w}\\b`, 'gi'), best.word);
  }
  return fixed;
}

/**
 * Hybrid retrieval: semantic (embeddings, when available) + keyword (Postgres full text).
 * Returns { chunks, mode } where mode is 'hybrid' or 'keyword'.
 */
// strict (no AI model): only passages containing every key word. With an AI model the model itself checks the
// passages and answers only when they really cover the question, so more candidate passages are passed on.
export async function retrieve(db, { clinicId, documentIds, query: asked, hasEmbeddings, strict = true, topK = 8 }) {
  const query = await correctSpelling(db, clinicId, documentIds, asked);
  const byId = new Map();
  const lists = [];

  // Search with the question's key words only, so filler like 'right' or 'issue' cannot change which passages are found.
  const fts = await repo.ftsSearch(db, clinicId, documentIds, rawWords(query).join(' ') || query, 20);
  const any = fts.length >= 5 ? [] : await repo.ftsAnySearch(db, clinicId, documentIds, keywords(query), 20);
  const ftsRows = [...fts, ...any.filter((a) => !fts.some((f) => f.id === a.id))];
  for (const r of ftsRows) byId.set(r.id, { id: r.id, documentId: r.document_id, pageStart: r.page_start, pageEnd: r.page_end, content: r.content, keywordRank: Number(r.rank) });
  lists.push(ftsRows.map((r) => r.id));

  let mode = 'keyword';
  const cosine = new Map();
  if (hasEmbeddings) {
    const [qv] = await embed([query]);
    const qn = norm(qv);
    // only vectors from the same model as the question's (a different AI key makes different-sized vectors)
    const all = (await Promise.all(documentIds.map((d) => vectorsFor(db, clinicId, d)))).flat().filter((c) => c.vec.length === qv.length);
    const scored = all.map((c) => ({ c, s: dot(qv, c.vec) / (qn * norm(c.vec) || 1) })).sort((a, b) => b.s - a.s).slice(0, 20);
    for (const { c, s } of scored) { cosine.set(c.id, s); if (!byId.has(c.id)) byId.set(c.id, { id: c.id, documentId: c.documentId, pageStart: c.pageStart, pageEnd: c.pageEnd, content: c.content }); }
    lists.push(scored.map((x) => x.c.id));
    // cosine for keyword-only hits too, so the relevance threshold applies to everything
    for (const r of ftsRows) if (!cosine.has(r.id)) { const c = all.find((x) => x.id === r.id); if (c) cosine.set(r.id, dot(qv, c.vec) / (qn * norm(c.vec) || 1)); }
    mode = 'hybrid';
  }

  let ranked = fuse(lists).map(({ id, rrf }) => ({ ...byId.get(id), rrf, score: cosine.get(id) ?? null }));
  // Relevance threshold
  if (mode === 'hybrid') ranked = ranked.filter((c) => (c.score ?? 0) >= minScore());
  else {
    // keyword-only: a passage must contain the question's distinctive terms (e.g. the medicine name)
    // and most of the other key terms; best coverage first, then text-search rank.
    const words = rawWords(query);
    const total = Math.max(1, (await repo.chunkStats(db, clinicId, documentIds)).chunks);
    const freq = await Promise.all(words.map((w) => repo.termFrequency(db, clinicId, documentIds, w)));
    const known = words.filter((_, i) => freq[i] > 0);                       // words that exist in the book at all
    const distinctive = words.filter((_, i) => freq[i] > 0 && freq[i] / total <= 0.03);
    // Only answer when certain: if ANY key word of the question never occurs in the book, it is not about this book.
    if (!words.length || !known.length || (strict && known.length < words.length)) ranked = [];
    ranked = ranked
      .filter((c) => !distinctive.length || coverage(query, c.content, distinctive) === 1)
      .map((c) => ({ ...c, cov: coverage(query, c.content, known.length ? known : words) })).filter((c) => (strict ? c.cov === 1 : c.cov >= 0.5))
      .sort((a, b) => b.cov - a.cov || (b.keywordRank ?? 0) - (a.keywordRank ?? 0));
  }
  return { chunks: ranked.slice(0, topK), mode, query };
}
