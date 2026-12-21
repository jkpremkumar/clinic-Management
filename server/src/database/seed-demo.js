// DEV ONLY: creates one demo clinic with a doctor, receptionist and worker (dummy data).
import { pool } from './pool.js';
import * as users from '../repositories/users.repo.js';
import * as clinics from '../repositories/clinics.repo.js';
import { hashPassword } from '../services/auth.service.js';

if (process.env.NODE_ENV === 'production') { console.error('Refusing to seed demo data in production'); process.exit(1); }
const PASSWORD = 'Demo@Clinic2026';
const people = [
  ['doctor@abc-clinic.local', 'Dr. Anand Rao', 'doctor'],
  ['reception@abc-clinic.local', 'Kumar Reception', 'receptionist'],
  ['worker@abc-clinic.local', 'Priya Worker', 'worker'],
];
if (await users.findByEmail(people[0][0])) console.log('Demo clinic already exists');
else {
  const clinic = await clinics.create(pool, { name: 'ABC Homeopathy Clinic' });
  const hash = await hashPassword(PASSWORD);
  for (const [email, fullName, role] of people) {
    const u = await users.create(pool, { email, fullName, passwordHash: hash });
    await users.addMember(pool, { clinicId: clinic.id, userId: u.id, role });
  }
  console.log(`Demo clinic created. Password for all demo users: ${PASSWORD}`);
}
await pool.end();
