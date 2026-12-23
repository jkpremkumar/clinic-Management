// Platform owner only. Creates a whole new client organization in one step:
// its own clinic, ONE doctor login and up to TWO staff logins (receptionist / worker).
// The new clinic starts completely empty and its users can only ever see that clinic's data.
//
//   npm run client:create -w server -- --org "Sri Lakshmi Homeo" \
//        --doctor-name "Dr. Name" --doctor-email doctor@example.com \
//        --staff1-name "Reception Name" --staff1-email reception@example.com [--staff1-role receptionist] \
//        --staff2-name "Worker Name"    --staff2-email worker@example.com    [--staff2-role worker]
//
// Each login gets a random password that is printed ONCE. Save it and give it to the person.
import crypto from 'node:crypto';
import { pool } from './pool.js';
import * as users from '../repositories/users.repo.js';
import * as clinics from '../repositories/clinics.repo.js';
import * as audit from '../repositories/audit.repo.js';
import { hashPassword } from '../services/auth.service.js';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const fail = (m) => { console.error(`\n${m}\n`); process.exit(1); };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const org = arg('org')?.trim();
if (!org) fail('Missing --org "Organization name". Run with --doctor-name/--doctor-email and optional --staff1-*/--staff2-* (see the top of this file).');
const people = [{ role: 'doctor', name: arg('doctor-name'), email: arg('doctor-email') }];
for (const n of [1, 2]) {
  if (!arg(`staff${n}-email`) && !arg(`staff${n}-name`)) continue;
  const role = arg(`staff${n}-role`) ?? (n === 1 ? 'receptionist' : 'worker');
  if (!['receptionist', 'worker'].includes(role)) fail(`--staff${n}-role must be receptionist or worker`);
  people.push({ role, name: arg(`staff${n}-name`), email: arg(`staff${n}-email`) });
}
for (const p of people) {
  p.email = p.email?.trim().toLowerCase();
  if (!p.name?.trim() || !p.email || !EMAIL.test(p.email)) fail(`Each login needs a name and a valid email (check the ${p.role}).`);
}
if (new Set(people.map((p) => p.email)).size !== people.length) fail('Each login needs a different email.');

// 12 characters with upper, lower, digit and symbol; no look-alike letters.
function tempPassword() {
  const pick = (set) => set[crypto.randomInt(set.length)];
  const U = 'ABCDEFGHJKLMNPQRSTUVWXYZ', L = 'abcdefghijkmnpqrstuvwxyz', D = '23456789', S = '@#$%&*';
  const chars = [pick(U), pick(L), pick(D), pick(S), ...Array.from({ length: 8 }, () => pick(U + L + D))];
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

for (const p of people) if (await users.findByEmail(p.email)) fail(`${p.email} already has an account.`);

const client = await pool.connect();
const created = [];
try {
  await client.query('BEGIN');
  const clinic = await clinics.create(client, { name: org });
  for (const p of people) {
    const password = tempPassword();
    const u = await users.create(client, { email: p.email, fullName: p.name.trim(), passwordHash: await hashPassword(password) });
    await users.addMember(client, { clinicId: clinic.id, userId: u.id, role: p.role });
    created.push({ ...p, password });
  }
  await client.query('COMMIT');
  await audit.log({ clinicId: clinic.id, action: 'clinic.create', entity: 'clinic', entityId: clinic.id, metadata: { via: 'cli', logins: people.length } });
  console.log(`\nClient created: ${org}\n`);
  console.log('Role          Email                                   Temporary password');
  for (const c of created) console.log(`${c.role.padEnd(13)} ${c.email.padEnd(39)} ${c.password}`);
  console.log('\nSave these now: the passwords are not shown again. Each person signs in at the website and sees only this clinic.\n');
} catch (e) { await client.query('ROLLBACK'); fail(`Could not create the client: ${e.message}`); } finally { client.release(); await pool.end(); }
