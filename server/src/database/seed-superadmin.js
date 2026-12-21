import { pool } from './pool.js';
import * as users from '../repositories/users.repo.js';
import { hashPassword } from '../services/auth.service.js';

const email = process.env.SUPERADMIN_EMAIL?.toLowerCase();
const password = process.env.SUPERADMIN_PASSWORD;
if (!email || !password) { console.error('Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD'); process.exit(1); }

if (await users.findByEmail(email)) console.log('Super admin already exists');
else {
  await users.create(pool, { email, fullName: 'Platform Owner', passwordHash: await hashPassword(password), isSuperAdmin: true });
  console.log(`Super admin created: ${email}`);
}
await pool.end();
