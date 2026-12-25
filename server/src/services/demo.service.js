// Free demo accounts. Anyone may sign in with Google and try Clinq in a clinic of their own, with limits:
// a few patients, reference books and AI questions, for a few days. Paying clinics ('full' plan) have no such limits.
import { env } from '../config/env.js';
import { pool, withClinic } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import * as users from '../repositories/users.repo.js';
import { sendMail } from './mailer.js';

const L = env.demo;
const buy = (what) => `${what} To keep using Clinq, buy the full version: email ${env.supportEmail}.`;
export const limitError = (what) => new HttpError(403, buy(what), 'DEMO_LIMIT');
export const isDemo = (m) => m?.plan === 'demo';
export const demoExpired = (m) => isDemo(m) && m.demo_expires_at && new Date(m.demo_expires_at) <= new Date();
export const expiredError = () => new HttpError(403, buy(`Your ${L.days}-day free demo has ended.`), 'DEMO_EXPIRED');

export const aiLimitMessage = () => buy(`You have used all ${L.maxAiQuestions} free AI questions of the demo.`);

const planOf = async (db, clinicId) => (await db.query('SELECT plan, ai_questions_used FROM clinics WHERE id = $1', [clinicId])).rows[0];
// Patients ever added (numbers are never reused, so deleting patients does not give more room).
const patientsAdded = async (db, clinicId) =>
  Math.max(0, ((await db.query('SELECT next_value FROM patient_sequences WHERE clinic_id = $1', [clinicId])).rows[0]?.next_value ?? 1000) - 1000);
const booksKept = async (db, clinicId) =>
  (await db.query(`SELECT count(*)::int AS n FROM reference_documents WHERE clinic_id = $1 AND status <> 'failed'`, [clinicId])).rows[0].n;

/** Inside a clinic transaction, before adding a patient. */
export async function assertCanAddPatient(db, clinicId) {
  if (!isDemo(await planOf(db, clinicId))) return;
  if ((await patientsAdded(db, clinicId)) >= L.maxPatients) throw limitError(`The free demo allows ${L.maxPatients} patients.`);
}

/** The number of reference books this clinic may keep (null: the normal limit applies). */
export async function demoBookLimit(db, clinicId) {
  return isDemo(await planOf(db, clinicId)) ? L.maxBooks : null;
}

/** Counts one AI question; false when a demo clinic has used them all. */
export async function useAiQuestion(clinicId) {
  const r = await pool.query(
    `UPDATE clinics SET ai_questions_used = ai_questions_used + 1
      WHERE id = $1 AND (plan <> 'demo' OR ai_questions_used < $2) RETURNING id`, [clinicId, L.maxAiQuestions]);
  return r.rowCount > 0;
}

/** What the demo banner shows. */
export async function status(auth) {
  const m = await users.findMembership(auth.userId);
  if (!isDemo(m)) return { plan: 'full' };
  return withClinic(auth.clinicId, async (db) => {
    const c = await planOf(db, auth.clinicId);
    const msLeft = new Date(m.demo_expires_at) - Date.now();
    return {
      plan: 'demo', expiresAt: m.demo_expires_at, daysLeft: Math.max(0, Math.ceil(msLeft / 864e5)), supportEmail: env.supportEmail,
      patients: { used: await patientsAdded(db, auth.clinicId), max: L.maxPatients },
      books: { used: await booksKept(db, auth.clinicId), max: L.maxBooks },
      aiQuestions: { used: Math.min(c.ai_questions_used, L.maxAiQuestions), max: L.maxAiQuestions },
    };
  });
}

/** A new demo clinic with this person as its doctor (no password: they sign in with Google). */
export async function createDemoAccount({ email, fullName, clerkUserId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const first = fullName.split(' ')[0];
    const clinic = (await client.query(
      `INSERT INTO clinics(name, email, plan, demo_expires_at) VALUES ($1, $2, 'demo', now() + make_interval(days => $3)) RETURNING id`,
      [`${first}'s Clinic`, email, L.days])).rows[0];
    const user = await users.create(client, { email, fullName });
    await client.query('UPDATE users SET clerk_user_id = $2 WHERE id = $1', [user.id, clerkUserId]);
    await users.addMember(client, { clinicId: clinic.id, userId: user.id, role: 'doctor' });
    await client.query('COMMIT');
    return { ...user, clerk_user_id: clerkUserId };
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}

/** A "Buy Clinq" request: stored, then emailed to the sales inbox. */
export async function requestPurchase(auth, f) {
  const [m, u] = [await users.findMembership(auth.userId), await users.findById(auth.userId)];
  const row = (await pool.query(
    `INSERT INTO buy_requests(clinic_id, user_id, name, phone, email, clinic_name, city, doctors, message)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, created_at`,
    [auth.clinicId ?? null, auth.userId, f.name, f.phone, f.email, f.clinicName ?? null, f.city ?? null, f.doctors ?? null, f.message ?? null])).rows[0];
  const text = [
    'Someone wants to buy Clinq.', '',
    `Name:        ${f.name}`, `Mobile:      ${f.phone}`, `Email:       ${f.email}`,
    `Clinic:      ${f.clinicName ?? '-'}`, `City:        ${f.city ?? '-'}`, `Doctors:     ${f.doctors ?? '-'}`,
    `Account:     ${u?.email ?? '-'}, ${m?.clinic_name ?? '-'} (${m?.plan === 'demo' ? 'free demo' : 'full plan'})`, '',
    'Message:', f.message ?? '-', '', `Sent: ${new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
  ].join('\n');
  // Emailed in the background so the person does not wait for Gmail; the request is already saved.
  if (env.salesEmail) {
    sendMail({ to: env.salesEmail, replyTo: f.email, subject: `Clinq purchase request: ${f.name} (${f.clinicName ?? f.phone})`, text })
      .then((ok) => ok && pool.query('UPDATE buy_requests SET emailed = true WHERE id = $1', [row.id]))
      .catch(() => {});
  }
  return { ok: true };
}
