import { chat, aiConfigured } from './openai.js';
import { notLatin, toEnglishQueryPrompt } from './language.js';
import { remedyName } from './remedy.js';
import { NOT_FOUND, systemPrompt, userPrompt, condensePrompt } from './prompt.js';
import { retrieve, rawWords, coverage } from './retrieval.js';

const pagesLabel = (c) => (c.pageStart === c.pageEnd ? `${c.pageStart}` : `${c.pageStart}-${c.pageEnd}`);

function toSources(docs, chunks) {
  const nameOf = (id) => docs.find((d) => d.id === id)?.name ?? docs[0].name;
  const seen = new Set();
  return chunks.filter((c) => { const k = `${c.pageStart}-${c.pageEnd}`; return seen.has(k) ? false : seen.add(k); }).map((c) => ({
    document: nameOf(c.documentId), pageStart: c.pageStart, pageEnd: c.pageEnd,
    excerpt: c.content.slice(0, 320) + (c.content.length > 320 ? '…' : ''),
    score: c.score != null ? Math.round(c.score * 100) / 100 : null,
  }));
}

// Keeps a model answer short and clean: "- " bullets, at most 5 of them, and no medicine name repeated on
// every bullet when the whole answer is about one medicine.
export function tidyAnswer(text) {
  let lines = text.split('\n').map((l) => l.replace(/^\s*[*•]\s+/, '- '));
  let bullets = 0;
  lines = lines.filter((l) => !l.startsWith('- ') || ++bullets <= 5);
  // a heading line ("**Bryonia**:") left with no bullet under it is dropped
  lines = lines.filter((l, i) => !/^\*\*[^*]+\*\*:?\s*$/.test(l.trim()) || (lines.slice(i + 1).find((x) => x.trim()) ?? '').startsWith('- '));
  const names = lines.filter((l) => l.startsWith('- ')).map((l) => l.match(/^- \*\*([^*]+)\*\*:?\s*/)?.[1]);
  if (names.length > 1 && names.every((n) => n && n === names[0])) lines = lines.map((l) => l.replace(/^- \*\*[^*]+\*\*:?\s*/, '- '));
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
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

// "Drosera is for cough, right?" / "Does Arnica help bruises?": the doctor wants a yes/no. Without a language model we can only
// say the book mentions it (never a medical judgement), and show the passage.
export const isConfirmQuestion = (q) => /^\s*(is|are|does|do|can|will|was|were|should)\b/i.test(q) || /\b(right|correct|true|yes or no|isn'?t it|no)\s*\??\s*$/i.test(q);

// ---- keyword-mode answer cleaning ----
// Book-history / bibliography sentences: true, but no use to a doctor asking about a medicine.
const BIBLIO = /\b(fragmenta|edit\.|edition|editions|vol\.|volume|provings?|prover|translat\w*|preface|materia medica pura|chronic diseases|hahnemann|author|publish\w*|footnote|cf\.|ibid|allopath\w*)\b/i;
// Words that show a sentence is about a complaint, a symptom or a use.
const CLINICAL = /\b(cure[sd]?|useful|indicated|remed\w*|relie\w+|pains?|aches?|headache|cough\w*|fever|chill|thirst|vomit\w*|nause\w*|diarrh\w*|constipat\w*|cramp\w*|spasm\w*|swell\w*|inflam\w*|bleed\w*|haemorrh\w*|sleep\w*|anxi\w*|weak\w*|giddi\w*|vertigo|eruption\w*|itch\w*|stitch\w*|burning|sore\w*|complaint\w*|catarrh|asthma|whooping|throat|stomach|chest|head|eyes?|skin|urine|menses|worse|better|aggravat\w*|ameliorat\w*)\b/i;
const stemOf = (w) => w.slice(0, Math.max(4, w.length - 2));
const has = (text, w) => (w.length <= 4 ? new RegExp(`\\b${w}\\b`, 'i') : new RegExp(`\\b${stemOf(w)}`, 'i')).test(text);

// Scanning (OCR) errors: words stuck together or misread ("aceountof", "aiikle", "1 1 b"). Such sentences are not shown.
const COMMON = /^(a|i|o)$/i;
export function looksGarbled(x) {
  const words = x.split(/\s+/).map((w) => w.replace(/[^A-Za-z'-]/g, '')).filter(Boolean);
  const odd = words.filter((w) => (w.length === 1 && !COMMON.test(w)) || w.length > 18 || /(.)\1\1/.test(w) || /[a-z][A-Z]/.test(w) || /ii(?!i)|[^aeiouy\s'-]{5,}/i.test(w));
  return odd.length > 0;
}

// Removes reference numbers ("symptoms 135, 137 and 145", "p. 40", "[3]"), footnote marks and stray spacing.
export function cleanSentence(s) {
  let t = s
    .replace(/,?\s*according to the indications given by symptoms?[^.;]*/gi, '')
    .replace(/\b(symptoms?|sympt\.|S\.|pp?\.|pages?|no\.|nos\.|§+)\s*\d[\d,\s\-–]*(?:and\s*\d+)?/gi, '')
    .replace(/\[[^\]]*\]|\([^)]*\d[^)]*\)/g, '')
    .replace(/\(?\baft\.?[^)\].]*[)\]]?/gi, '')                 // "(aft. 3 h.)" timing notes
    .replace(/[*†‡§¶~\\|\[\]{}<>]+/g, ' ').replace(/-\)-|\(\s*\)|\(\s*$/g, ' ')
    .replace(/,?\s*\d+\s*\.?\s*$/, '.')                           // trailing reference number "…cough, 150."
    .replace(/\s+([,.;:])/g, '$1').replace(/,\s*([,.])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  // OCR junk before the first real word: "X 3, 24 h -)- Painful…", "J Paralytic…", ") Fever…", "109 Pain…"
  t = t.replace(/^(?:(?:\d+|[^\sA-Za-z]+|(?![AI]\s)[A-Za-z])(?:\s+|(?=[A-Z]))[,.;:]?\s*)+/, '');
  t = t.replace(/^(thus|so|hence|therefore|also|and|but),?\s+(for example,?\s*)?/i, '');
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/**
 * A short, clear answer from one passage, or null when it is not clear enough to show.
 * The medicine name usually sits in the page heading (c.remedy), so a key word that IS the medicine name counts as covered.
 */
export function clearAnswer(c, keys) {
  const remedyWords = (c.remedy ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const isRemedyWord = (k) => remedyWords.some((r) => r.startsWith(stemOf(k)) || k.startsWith(stemOf(r)));
  const needed = keys.filter((k) => !isRemedyWord(k));
  if (needed.length === keys.length && remedyWords.length === 0 && !keys.length) return null;
  const sentences = (c.content.match(/[^.!?]+[.!?]+/g) ?? []).map((x) => x.trim())
    .filter((x) => x.length > 30 && !BIBLIO.test(x)).map(cleanSentence)
    .filter((x) => x.length > 30 && /^[A-Z]/.test(x) && !/\d/.test(x) && !looksGarbled(x));
  let picked;
  if (needed.length) {
    // every sentence shown must mention something asked; together they must cover every key word
    picked = sentences.filter((x) => needed.some((k) => has(x, k)));
    const best = picked.find((x) => needed.every((k) => has(x, k)));
    picked = best ? [best, ...picked.filter((x) => x !== best)].slice(0, 2) : picked.slice(0, 2);
    if (!needed.every((k) => picked.some((x) => has(x, k)))) return null;
    if (keys.some(isRemedyWord) === false && !picked.some((x) => keys.every((k) => has(x, k))) && keys.length > 1) return null;
  } else {
    // the question is only the medicine name ("drosera use case"): show what this medicine's passage says it acts on
    if (!remedyWords.length || !keys.length) return null;
    picked = sentences.filter((x) => CLINICAL.test(x)).slice(0, 2);
  }
  if (!picked.length) return null;
  const text = picked.join(' ');
  return text.length > 420 ? `${text.slice(0, 420).replace(/\s+\S*$/, '')}…` : text;
}

/** db: clinic-scoped client; docs: the clinic's active books. Returns { content, sources, mode }. */
export async function answerQuestion(db, { clinicId, docs, hasEmbeddings, question, history, answerLanguage = null }) {
  const llm = aiConfigured();
  let query = question;
  if (llm && history.length) {
    try { query = (await chat(condensePrompt(history.slice(-6), question), { temperature: 0, maxTokens: 80 })) || question; } catch { /* fall back */ }
  }
  // A question typed in Tamil (or another Indian script): the books are English, so search in English.
  if (llm && notLatin(query)) {
    try { query = (await chat(toEnglishQueryPrompt(query), { temperature: 0, maxTokens: 60 })) || query; } catch { /* fall back */ }
  }

  const found = await retrieve(db, { clinicId, documentIds: docs.map((d) => d.id), query, hasEmbeddings: hasEmbeddings && llm, strict: !llm });
  const { chunks, mode } = found;
  query = found.query;   // spelling corrected
  if (!chunks.length) return { content: NOT_FOUND, sources: [], mode: llm ? mode : 'keyword' };
  // Label each passage with the medicine whose page headers surround it (e.g. "Drosera").
  for (const c of chunks) c.remedy = await remedyName(db, clinicId, c.documentId, c.pageStart);

  if (!llm) return keywordAnswer(docs, chunks, query, question);

  let raw;
  try {
    raw = await chat([
      { role: 'system', content: systemPrompt(docs.map((d) => d.name).join('", "')) },
      ...history.slice(-4).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) })),
      { role: 'user', content: userPrompt(question, chunks) + (answerLanguage ? `\n\nWrite the whole answer in ${answerLanguage}, keeping medicine names in English.` : '') },
    ]);
  } catch {
    // AI model busy or out of free quota: answer from the book text alone rather than failing.
    return keywordAnswer(docs, chunks, query, question);
  }
  if (raw.includes(NOT_FOUND)) return { content: NOT_FOUND, sources: [], mode };
  // Page tags guide which sources to show; they are removed from the visible answer text.
  return { content: tidyAnswer(stripCitations(raw)), sources: toSources(docs, citedChunks(raw, chunks)), mode };
}

// Without an AI model: only clean, on-topic sentences are shown; if none are clear enough, the assistant does not answer.
function keywordAnswer(docs, chunks, query, question) {
  const keys = rawWords(query);
  const good = chunks.slice(0, 8).map((c) => ({ c, t: clearAnswer(c, keys) })).filter(({ t }) => t);
  const seen = new Set();   // the same sentence often sits in two overlapping passages: show it once
  for (const g of good) { g.t = g.t.split(/(?<=[.!?…])\s+/).filter((x) => !seen.has(x) && seen.add(x)).join(' '); }
  good.splice(0, good.length, ...good.filter(({ t }) => t).slice(0, 2));
  if (!good.length) return { content: NOT_FOUND, sources: [], mode: 'keyword' };
  const top = good.map((g) => g.c);
  const points = good.map(({ c, t }) => (c.remedy ? `**${c.remedy}:** ${t}` : t));
  return {
    content: (/\b(not|never|no)\b/i.test(question) ? 'The reference book does mention this:\n' : isConfirmQuestion(question) ? 'Yes, the reference book mentions this:\n' : '') + points.map((p) => `- ${p}`).join('\n'),
    sources: toSources(docs, top), mode: 'keyword',
  };
}
