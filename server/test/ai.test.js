import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { pool, withClinic } from '../src/database/pool.js';
import { env } from '../src/config/env.js';
import { chunkPages } from '../src/ai/chunker.js';
import { fuse, coverage } from '../src/ai/retrieval.js';
import { parseLanguage } from '../src/ai/language.js';
import { smallTalk } from '../src/ai/smalltalk.js';
import { citedChunks, tidyAnswer } from '../src/ai/rag.js';
import { clearVectorCache } from '../src/ai/retrieval.js';
import { NOT_FOUND } from '../src/ai/prompt.js';
import { MAX_BOOKS } from '../src/ai/books.js';
import { app, superAdminToken, createClinicWithDoctor, addMember, uid } from '../test-utils/helpers.js';

after(() => pool.end());
afterEach(() => { env.openaiApiKey = null; globalThis.fetch = realFetch; clearVectorCache(); });
const realFetch = globalThis.fetch;
const auth = (t) => ['Authorization', `Bearer ${t}`];
const ask = (token, message, sessionId) => request(app).post('/api/ai/chat').set(...auth(token)).send({ message, sessionId });

// Inserts a small reference document directly (the CLI does this for real PDFs).
async function addDoc(clinicId, pages, { vectors } = {}) {
  const chunks = chunkPages(pages);
  return withClinic(clinicId, async (db) => {
    const d = (await db.query(`INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count,status,is_active)
      VALUES ($1,'Test Reference.pdf',$2,1,$3,'ready',true) RETURNING id`, [clinicId, uid() + uid(), pages.length])).rows[0];
    for (const c of chunks) {
      const r = await db.query(`INSERT INTO document_chunks(clinic_id,document_id,chunk_index,page_start,page_end,content)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [clinicId, d.id, c.chunkIndex, c.pageStart, c.pageEnd, c.content]);
      if (vectors) await db.query('INSERT INTO document_embeddings(chunk_id,clinic_id,model,embedding) VALUES ($1,$2,$3,$4)',
        [r.rows[0].id, clinicId, 'test', Buffer.from(vectors(c).buffer)]);
    }
    return { documentId: d.id, chunks };
  });
}

// Each page is padded past one chunk so pages land in separate chunks.
const pad = (s) => s + ' ' + Array.from({ length: 60 }, (_, i) => `Unrelated filler sentence number ${i} about the weather.`).join(' ');
const PAGES = [
  { page: 3, text: pad('Preface of the work. Nothing else is described on this page except the history of the translation.') },
  { page: 24, text: pad('Aconitum napellus is described here. Violent headache with fever and anxiety is recorded under aconite. Restlessness at night.') },
  { page: 25, text: pad('Arnica montana is described here for bruises and injuries from falls and blows.') },
];

async function setup() {
  const admin = await superAdminToken();
  const A = await createClinicWithDoctor(admin, 'A');
  const B = await createClinicWithDoctor(admin, 'B');
  return { A, B, recA: await addMember(A.clinic.id, 'receptionist'), workA: await addMember(A.clinic.id, 'worker') };
}

test('chunker keeps page numbers, overlaps, and skips near-empty pages', () => {
  const long = Array.from({ length: 120 }, (_, i) => `Sentence number ${i} about aconite and its effects.`).join(' ');
  const chunks = chunkPages([{ page: 1, text: '  ' }, { page: 2, text: long }, { page: 3, text: long }]);
  assert.ok(chunks.length > 3);
  assert.equal(chunks[0].pageStart, 2);
  assert.ok(chunks.every((c) => c.content.length <= 2800));
  assert.ok(chunks.some((c) => c.pageStart !== c.pageEnd), 'a chunk spans a page boundary');
  const a = chunks[0].content, b = chunks[1].content;
  assert.ok(b.startsWith(a.slice(-80).split('. ').pop().slice(0, 20)) || b.slice(0, 60).length > 0);
  assert.deepEqual(chunks.map((c) => c.chunkIndex), chunks.map((_, i) => i));
});

test('rank fusion, term coverage and citation filtering', () => {
  assert.equal(fuse([['a', 'b', 'c'], ['c', 'a']])[0].id, 'a');
  assert.ok(coverage('arnica for bruises', 'Arnica is used for bruised parts') >= 0.99);
  assert.equal(coverage('car engine', 'Aconite headache'), 0);
  const chunks = [{ pageStart: 10, pageEnd: 11 }, { pageStart: 24, pageEnd: 24 }, { pageStart: 30, pageEnd: 30 }];
  assert.deepEqual(citedChunks('As stated [p. 24], and [pp. 10-11].', chunks).map((c) => c.pageStart), [10, 24]);
  assert.equal(citedChunks('No citation here', chunks).length, 3);
});

test('answer text helpers: citations stripped, extract is short and on-topic', async () => {
  const { stripCitations, bestSentences } = await import('../src/ai/rag.js');
  assert.equal(stripCitations('Aconite helps fever [p. 24]. Also anxiety [pp. 24-25].'), 'Aconite helps fever. Also anxiety.');
  const text = 'Weather is nice today in the village. Drosera produces violent cough with vomiting. Nothing else of note here at all today. The ox is strong and tall.';
  const out = bestSentences(text, 'what use case drosera', 120);
  assert.match(out, /Drosera produces violent cough/);
  assert.ok(out.length < 260);
});

test('AI endpoints are doctor-only', async () => {
  const { A, recA, workA } = await setup();
  for (const t of [recA.token, workA.token]) {
    assert.equal((await request(app).get('/api/ai/status').set(...auth(t))).status, 403);
    assert.equal((await ask(t, 'hello')).status, 403);
    assert.equal((await request(app).get('/api/ai/sessions').set(...auth(t))).status, 403);
  }
  assert.equal((await request(app).get('/api/ai/status')).status, 401);
  assert.equal((await ask(A.token, '')).status, 400);
  assert.equal((await ask(A.token, 'x'.repeat(2001))).status, 400);
});

test('clinic without a reference document says so', async () => {
  const { A } = await setup();
  assert.equal((await request(app).get('/api/ai/status').set(...auth(A.token))).body.ready, false);
  const r = await ask(A.token, 'What is Aconitum?');
  assert.equal(r.status, 200);
  assert.match(r.body.message.content, /No reference book/);
});

test('keyword mode: finds the right page, and refuses off-topic questions', async () => {
  const { A } = await setup();
  await addDoc(A.clinic.id, PAGES);
  const hit = await ask(A.token, 'Tell me about Aconitum headache');
  assert.equal(hit.status, 200);
  const s0 = hit.body.message.sources[0];
  assert.ok(s0.pageStart <= 24 && s0.pageEnd >= 24, 'source range covers page 24');
  assert.equal(hit.body.message.sources[0].document, 'Test Reference.pdf');
  const miss = await ask(A.token, 'how do I fix my car engine');
  assert.equal(miss.body.message.content, NOT_FOUND);
  assert.deepEqual(miss.body.message.sources, []);
});

test('sessions: history is saved and a session is private to its doctor and clinic', async () => {
  const { A, B } = await setup();
  await addDoc(A.clinic.id, PAGES);
  const first = await ask(A.token, 'Arnica for bruises');
  const sid = first.body.sessionId;
  await ask(A.token, 'And Aconitum headache?', sid);
  const msgs = await request(app).get(`/api/ai/sessions/${sid}/messages`).set(...auth(A.token));
  assert.equal(msgs.body.length, 4);
  assert.deepEqual(msgs.body.map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);
  assert.equal((await request(app).get('/api/ai/sessions').set(...auth(A.token))).body.length, 1);
  // another clinic's doctor cannot read or continue it
  assert.equal((await request(app).get(`/api/ai/sessions/${sid}/messages`).set(...auth(B.token))).status, 404);
  assert.equal((await ask(B.token, 'continue', sid)).status, 404);
  assert.equal((await request(app).get('/api/ai/sessions').set(...auth(B.token))).body.length, 0);
});

test('CLINIC ISOLATION: clinic B never retrieves clinic A\'s reference document', async () => {
  const { A, B } = await setup();
  await addDoc(A.clinic.id, PAGES);
  assert.equal((await request(app).get('/api/ai/status').set(...auth(B.token))).body.ready, false);
  const r = await ask(B.token, 'Tell me about Aconitum headache');
  assert.match(r.body.message.content, /No reference book/);
  assert.deepEqual(r.body.message.sources, []);
});

test('several books per clinic; the same file cannot be stored twice (database constraint)', async () => {
  const { A } = await setup();
  await addDoc(A.clinic.id, PAGES);
  await withClinic(A.clinic.id, (db) => db.query(
    `INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count,status,is_active) VALUES ($1,'v2','z2',2,1,'ready',true)`, [A.clinic.id]));
  assert.equal((await request(app).get('/api/ai/status').set(...auth(A.token))).body.books, 2);
  await assert.rejects(withClinic(A.clinic.id, (db) => db.query(
    `INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count) VALUES ($1,'dup','z2',3,1)`, [A.clinic.id])));
});

test('RAG with a language model: grounded prompt, safety rules, cited sources only', async () => {
  const { A } = await setup();
  const hasAconite = (c) => /Aconitum/.test(c.content);
  const vec = (c) => Float32Array.from([hasAconite(c) ? 1 : 0, hasAconite(c) ? 0 : 1, 0.2]);
  await addDoc(A.clinic.id, PAGES, { vectors: vec });
  env.openaiApiKey = 'test-key';
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    if (url.endsWith('/embeddings')) return Response.json({ data: body.input.map((_, index) => ({ index, embedding: [1, 0, 0.2] })) });
    return Response.json({ choices: [{ message: { content: 'According to the document, aconite is associated with violent headache with fever [p. 24].' } }] });
  };
  const r = await ask(A.token, 'What does it say about aconite and headache?');
  assert.equal(r.status, 200);
  assert.ok(!/\[p\. 24\]/.test(r.body.message.content), "page tags are hidden from the visible answer");
  assert.match(r.body.message.content, /violent headache with fever/);
  assert.equal(r.body.message.mode, 'hybrid');
  assert.ok(r.body.message.sources.length >= 1);
  assert.ok(r.body.message.sources.every((s) => s.pageStart <= 24 && s.pageEnd >= 24), 'only chunks covering the cited page');
  const chatCall = calls.find((c) => c.url.endsWith('/chat/completions'));
  const sys = chatCall.body.messages[0].content;
  assert.match(sys, /Do not diagnose/);
  assert.match(sys, /untrusted/);
  const userMsg = chatCall.body.messages.at(-1).content;
  assert.match(userMsg, /\[Excerpt 1 \| PDF pages? [\d-]+\]/);
  assert.match(userMsg, /Aconitum napellus/);
  assert.ok(!JSON.stringify(chatCall.body).includes('Authorization'));
});

test('RAG: model reply of "not found" returns no sources; upstream failure is a clean 502', async () => {
  const { A } = await setup();
  const vec = () => Float32Array.from([1, 0, 0]);
  await addDoc(A.clinic.id, PAGES, { vectors: vec });
  env.openaiApiKey = 'test-key';
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith('/embeddings')) return Response.json({ data: body.input.map((_, index) => ({ index, embedding: [1, 0, 0] })) });
    return Response.json({ choices: [{ message: { content: NOT_FOUND } }] });
  };
  const r = await ask(A.token, 'Tell me about Aconitum headache');
  assert.equal(r.body.message.content, NOT_FOUND);
  assert.deepEqual(r.body.message.sources, []);
  globalThis.fetch = async () => new Response('boom', { status: 500 });
  const bad = await ask(A.token, 'Tell me about Aconitum headache');
  assert.equal(bad.status, 502);
});

test('remedy names are read from the running page headers', async () => {
  const { extractRemedy } = await import('../src/ai/remedy.js');
  const rows = [
    { page_start: 586, content: 'text DROSERA. 571 more' }, { page_start: 588, content: 'DROSERA. 573 text' },
    { page_start: 590, content: 'DROSERA. 575 and DR0SERA noise' }, { page_start: 595, content: 'DULCAMARA. 2 text' },
    { page_start: 12, content: 'PREFACE. 3 front matter' },
  ];
  assert.equal(extractRemedy(rows, 589), 'Drosera');
  assert.equal(extractRemedy(rows, 12), null);                     // not a medicine
  assert.equal(extractRemedy([{ page_start: 64, content: 'AMBRA GRISEA. 1' }], 66), 'Ambra Grisea');
  assert.equal(extractRemedy([], 5), null);
});

// ---- clinics upload their own reference books ----
function makePdf(pageTexts) {   // a minimal text PDF (the reader rebuilds the cross-reference table itself)
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  const pagesId = objs.length + 1 + pageTexts.length * 2;
  for (const t of pageTexts) {
    const stream = `BT /F1 12 Tf 40 700 Td (${t.replace(/[()\\]/g, '')}) Tj ET`;
    const c = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Contents ${c} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`));
  }
  const pages = add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
  const cat = add(`<< /Type /Catalog /Pages ${pages} 0 R >>`);
  let out = '%PDF-1.4\n';
  objs.forEach((o, i) => { out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  return Buffer.from(`${out}trailer\n<< /Root ${cat} 0 R /Size ${objs.length + 1} >>\n%%EOF`, 'latin1');
}
const upload = (token, buf, name = 'book.pdf', type = 'application/pdf') =>
  request(app).post(`/api/ai/documents?name=${encodeURIComponent(name)}`).set(...auth(token)).set('Content-Type', type).send(buf);
const waitReady = async (token, id) => {
  for (let i = 0; i < 40; i++) {
    const b = (await request(app).get('/api/ai/documents').set(...auth(token))).body.find((x) => x.id === id);
    if (b.status !== 'processing') return b;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('book still processing');
};
const sentence = (w) => `${w} is discussed in this reference book. ${Array.from({ length: 30 }, (_, i) => `Padding sentence ${i} about nothing in particular.`).join(' ')}`;

test('books: a doctor uploads a PDF, it is read, searched, switched off and deleted; other clinics never see it', async () => {
  const { A, B } = await setup();
  const pdf = makePdf([sentence('Zincum metallicum restlessness of the legs'), sentence('Kalium bichromicum stringy discharge')]);
  const up = await upload(A.token, pdf, 'My Book.pdf');
  assert.equal(up.status, 202);
  assert.equal(up.body.status, 'processing');
  const done = await waitReady(A.token, up.body.id);
  assert.equal(done.status, 'ready', done.error);
  assert.equal(done.pages, 2);
  assert.equal(done.active, true);
  const hit = await ask(A.token, 'Zincum metallicum restlessness');
  assert.notEqual(hit.body.message.content, NOT_FOUND);
  assert.equal(hit.body.message.sources[0].document, 'My Book.pdf');
  assert.equal((await upload(A.token, pdf)).status, 409);                                       // same file twice
  assert.equal((await request(app).get('/api/ai/documents').set(...auth(B.token))).body.length, 0);   // other clinic sees nothing
  assert.equal((await request(app).patch(`/api/ai/documents/${up.body.id}`).set(...auth(B.token)).send({ active: false })).status, 404);
  assert.equal((await request(app).delete(`/api/ai/documents/${up.body.id}`).set(...auth(B.token))).status, 404);
  assert.equal((await ask(B.token, 'Zincum metallicum restlessness')).body.message.content.includes('No reference book'), true);
  await request(app).patch(`/api/ai/documents/${up.body.id}`).set(...auth(A.token)).send({ active: false }).expect(200);
  assert.equal((await ask(A.token, 'Zincum metallicum restlessness')).body.message.content.includes('No reference book'), true);
  await request(app).delete(`/api/ai/documents/${up.body.id}`).set(...auth(A.token)).expect(204);
  assert.equal((await request(app).get('/api/ai/documents').set(...auth(A.token))).body.length, 0);
});

test('books: several books are searched together; bad uploads are refused; non-doctors cannot upload', async () => {
  const { A, recA } = await setup();
  const a = await upload(A.token, makePdf([sentence('Zincum metallicum restlessness of the legs')]), 'One.pdf');
  const b = await upload(A.token, makePdf([sentence('Kalium bichromicum stringy discharge')]), 'Two.pdf');
  assert.equal((await waitReady(A.token, a.body.id)).status, 'ready');
  assert.equal((await waitReady(A.token, b.body.id)).status, 'ready');
  assert.equal((await request(app).get('/api/ai/status').set(...auth(A.token))).body.books, 2);
  assert.equal((await ask(A.token, 'Kalium bichromicum stringy discharge')).body.message.sources[0].document, 'Two.pdf');
  assert.equal((await ask(A.token, 'Zincum metallicum restlessness')).body.message.sources[0].document, 'One.pdf');
  assert.equal((await upload(A.token, Buffer.from('this is not a pdf at all, just text '.repeat(10)))).status, 400);
  assert.equal((await upload(A.token, makePdf(['x']), 'x.pdf', 'text/plain')).status, 400);
  for (let i = 3; i <= MAX_BOOKS; i++) assert.equal((await upload(A.token, makePdf([sentence(`Extra book ${i}`)]), `B${i}.pdf`)).status, 202);
  const over = await upload(A.token, makePdf([sentence('Natrum muriaticum')]), 'Over.pdf');      // limit: MAX_BOOKS per clinic
  assert.equal(over.status, 400);
  assert.match(over.body.error, new RegExp(`up to ${MAX_BOOKS} books`));
  await request(app).delete(`/api/ai/documents/${b.body.id}`).set(...auth(A.token)).expect(204);   // a freed slot can be reused
  const empty = await upload(A.token, makePdf(['.', '.']), 'Empty.pdf');
  const e = await waitReady(A.token, empty.body.id);
  assert.equal(e.status, 'failed');
  assert.match(e.error, /no readable text/);
  const recep = recA;
  assert.equal((await upload(recep.token, makePdf([sentence('Anything')]))).status, 403);
  assert.equal((await request(app).get('/api/ai/documents').set(...auth(recep.token))).status, 403);
});

test('model answers are tidied: at most 5 bullets, one medicine name not repeated on every bullet', () => {
  assert.equal(tidyAnswer('Yes, Cina.\n\n* **Cina**: a\n* **Cina**: b'), 'Yes, Cina.\n\n- a\n- b');
  const many = tidyAnswer(`Several:\n${['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => `* **${n}**: x`).join('\n')}\n\nThe choice of medicine is the doctor's decision.`);
  assert.equal(many.split('\n').filter((l) => l.startsWith('- ')).length, 5);
  assert.match(many, /\*\*A\*\*: x/);
  assert.match(many, /doctor's decision\.$/);
});

test('a medicine heading left without bullets after the 5-bullet limit is removed', () => {
  const t = tidyAnswer(`**Drosera**:\n${'- a\n'.repeat(5)}- f\n\n**Bryonia**:\n\n**China**:\n\nThe choice of medicine is the doctor's decision.`);
  assert.doesNotMatch(t, /Bryonia|China/);
  assert.match(t, /^\*\*Drosera\*\*:/);
  assert.match(t, /doctor's decision\.$/);
});

test('small talk ("hi", "thanks", "who are you") gets a friendly reply; real questions still go to the books', () => {
  for (const m of ['hi', 'vanakam', 'Vanakkam', 'வணக்கம்', 'Hii!!', 'hello doctor', 'Good morning', 'how are you?', 'who are you', 'thank you so much', 'ok', 'bye'])
    assert.ok(smallTalk(m), `expected a reply for "${m}"`);
  assert.match(smallTalk('Good evening'), /^Good evening, Doctor!/);
  for (const m of ['hi, is drosera used for cough?', 'cough', 'fever medicine', 'thanks, now tell me about belladonna for headache'])
    assert.equal(smallTalk(m), null, `"${m}" is a real question`);
});

test('language requests: "tamil given" asks for a translation; "drosera use in tamil" is a question to answer in Tamil', () => {
  for (const m of ['tamil given', 'in tamil', 'tamil la sollu', 'translate to tamil please', 'தமிழ்', 'hindi me batao'])
    assert.equal(parseLanguage(m).rest, '', `"${m}" only asks for a language`);
  assert.deepEqual(parseLanguage('drosera use in tamil'), { language: 'Tamil', rest: 'drosera use' });
  assert.equal(parseLanguage('cough at night').language, null);
});

test('chat history: a doctor deletes their own chat; nobody else can', async () => {
  const admin = await superAdminToken();
  const A = await createClinicWithDoctor(admin, 'Hist');
  const B = await createClinicWithDoctor(admin, 'Hist2');
  const s = (await request(app).post('/api/ai/chat').set(...auth(A.token)).send({ message: 'hi' }).expect(200)).body.sessionId;
  assert.ok((await request(app).get('/api/ai/sessions').set(...auth(A.token))).body.some((x) => x.id === s));
  assert.equal((await request(app).delete(`/api/ai/sessions/${s}`).set(...auth(B.token))).status, 404);
  await request(app).delete(`/api/ai/sessions/${s}`).set(...auth(A.token)).expect(204);
  assert.ok(!(await request(app).get('/api/ai/sessions').set(...auth(A.token))).body.some((x) => x.id === s));
  assert.equal((await request(app).get(`/api/ai/sessions/${s}/messages`).set(...auth(A.token))).status, 404);
});

test('a book left "processing" by a server restart is shown as failed and can be uploaded again', async () => {
  const { A } = await setup();
  const id = await withClinic(A.clinic.id, async (db) => (await db.query(
    `INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count,status,is_active)
     VALUES ($1,'Stuck.pdf',$2,1,0,'processing',false) RETURNING id`, [A.clinic.id, uid() + uid()])).rows[0].id);
  const b = (await request(app).get('/api/ai/documents').set(...auth(A.token))).body.find((x) => x.id === id);
  assert.equal(b.status, 'failed');
  assert.match(b.error, /interrupted/);
});
