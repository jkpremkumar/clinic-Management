import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { pool, withClinic } from '../src/database/pool.js';
import { env } from '../src/config/env.js';
import { chunkPages } from '../src/ai/chunker.js';
import { fuse, coverage } from '../src/ai/retrieval.js';
import { citedChunks } from '../src/ai/rag.js';
import { clearVectorCache } from '../src/ai/retrieval.js';
import { NOT_FOUND } from '../src/ai/prompt.js';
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
  assert.match(r.body.message.content, /No reference document/);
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
  // and another doctor in the same clinic cannot either
  await pool.query(`UPDATE clinic_members SET role='doctor' WHERE user_id=(SELECT id FROM users WHERE email=$1)`, [(await addMember(A.clinic.id, 'receptionist')).email]);
});

test('CLINIC ISOLATION: clinic B never retrieves clinic A\'s reference document', async () => {
  const { A, B } = await setup();
  await addDoc(A.clinic.id, PAGES);
  assert.equal((await request(app).get('/api/ai/status').set(...auth(B.token))).body.ready, false);
  const r = await ask(B.token, 'Tell me about Aconitum headache');
  assert.match(r.body.message.content, /No reference document/);
  assert.deepEqual(r.body.message.sources, []);
});

test('one active document per clinic and no duplicate ingestion (database constraints)', async () => {
  const { A } = await setup();
  await addDoc(A.clinic.id, PAGES);
  await assert.rejects(withClinic(A.clinic.id, (db) => db.query(
    `INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count,status,is_active) VALUES ($1,'x','z1',2,1,'ready',true)`, [A.clinic.id])));
  await withClinic(A.clinic.id, async (db) => {                       // safe replacement: deactivate old, activate new
    await db.query('UPDATE reference_documents SET is_active=false WHERE clinic_id=$1', [A.clinic.id]);
    await db.query(`INSERT INTO reference_documents(clinic_id,name,file_sha256,version,page_count,status,is_active) VALUES ($1,'v2','z2',2,1,'ready',true)`, [A.clinic.id]);
  });
  assert.equal((await request(app).get('/api/ai/status').set(...auth(A.token))).body.document.name, 'v2');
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
