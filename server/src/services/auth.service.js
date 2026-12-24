import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import { randomToken, hashToken } from '../utils/tokens.js';
import { logger } from '../utils/logger.js';
import * as users from '../repositories/users.repo.js';
import * as tokens from '../repositories/tokens.repo.js';
import * as audit from '../repositories/audit.repo.js';
import * as demo from './demo.service.js';
import { verifyClerkToken } from './clerk.js';

const ACCESS_TTL = '15m';
const REFRESH_DAYS = 7;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
// Compared against when the user doesn't exist, to keep timing uniform.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export const hashPassword = (p) => bcrypt.hash(p, 12);

const signAccess = (user) => jwt.sign({ sub: user.id }, env.jwtAccessSecret, { expiresIn: ACCESS_TTL, algorithm: 'HS256' });

async function issueSession(user) {
  const refresh = randomToken();
  await tokens.createRefresh(user.id, hashToken(refresh), new Date(Date.now() + REFRESH_DAYS * 864e5));
  return { accessToken: signAccess(user), refreshToken: refresh };
}

export async function profile(user) {
  const m = user.is_super_admin ? null : await users.findMembership(user.id);
  return {
    id: user.id, email: user.email, fullName: user.full_name, isSuperAdmin: user.is_super_admin,
    role: m?.role ?? (user.is_super_admin ? 'super_admin' : null), clinicId: m?.clinic_id ?? null, clinicName: m?.clinic_name ?? null,
    plan: m?.plan ?? null, demoExpiresAt: m?.demo_expires_at ?? null,
  };
}

export async function login({ email, password }, ip) {
  const user = await users.findByEmail(email);
  const fail = () => new HttpError(401, 'Invalid email or password');
  if (!user || !user.password_hash || !user.is_active) { await bcrypt.compare(password, DUMMY_HASH); throw fail(); }
  if (user.locked_until && user.locked_until > new Date()) throw new HttpError(429, 'Account temporarily locked. Try again later.');
  if (!(await bcrypt.compare(password, user.password_hash))) {
    await users.recordLoginFailure(user.id, LOCK_MINUTES, MAX_FAILS);
    await audit.log({ userId: user.id, action: 'auth.login_failed', ip });
    throw fail();
  }
  const m = await users.findMembership(user.id);
  if (!user.is_super_admin && !m) throw new HttpError(403, 'No active clinic membership');
  if (demo.demoExpired(m)) throw demo.expiredError();
  await users.recordLoginSuccess(user.id);
  await audit.log({ clinicId: m?.clinic_id, userId: user.id, action: 'auth.login', ip });
  return { ...(await issueSession(user)), user: await profile(user) };
}

export async function refresh(refreshToken) {
  if (!refreshToken) throw new HttpError(401, 'No refresh token');
  const row = await tokens.consumeRefresh(hashToken(refreshToken));
  if (!row) throw new HttpError(401, 'Invalid refresh token');
  const user = await users.findById(row.user_id);
  if (!user?.is_active) throw new HttpError(401, 'Account disabled');
  if (demo.demoExpired(await users.findMembership(user.id))) throw demo.expiredError();
  return { ...(await issueSession(user)), user: await profile(user) };
}

/**
 * "Continue with Google" (through Clerk). A person seen for the first time gets a free demo clinic;
 * an existing Clinq user with the same verified Google email simply signs in.
 */
export async function loginWithClerk(clerkToken, ip) {
  const g = await verifyClerkToken(clerkToken);
  if (!g.email || !g.emailVerified) throw new HttpError(401, 'Your Google email address is not verified.');
  let user = (await users.findByClerkId(g.clerkUserId)) ?? (await users.findByEmail(g.email));
  let created = false;
  if (user?.is_super_admin) throw new HttpError(403, 'Sign in to this account with email and password.');
  if (!user) { user = await demo.createDemoAccount(g); created = true; }
  if (!user.is_active) throw new HttpError(401, 'Account disabled');
  if (!user.clerk_user_id) await users.linkClerk(user.id, g.clerkUserId);
  const m = await users.findMembership(user.id);
  if (!m) throw new HttpError(403, 'No active clinic membership');
  if (demo.demoExpired(m)) throw demo.expiredError();
  await users.recordLoginSuccess(user.id);
  await audit.log({ clinicId: m.clinic_id, userId: user.id, action: created ? 'auth.demo_signup' : 'auth.login_google', ip });
  return { ...(await issueSession(user)), user: await profile(user), created };
}

// Signed-in user changes their own password. Every other session is signed out; this device gets a fresh one.
export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await users.findById(userId);
  if (!user?.password_hash || !(await bcrypt.compare(currentPassword, user.password_hash)))
    throw new HttpError(400, 'Current password is incorrect');   // 400, not 401, so the client does not treat it as an expired session
  if (currentPassword === newPassword) throw new HttpError(400, 'Choose a password different from the current one');
  await users.setPassword(pool, userId, await hashPassword(newPassword));
  await tokens.revokeAllRefresh(userId);
  await audit.log({ userId, action: 'auth.password_changed' });
  return issueSession(user);
}

// A signed-in user edits their own display name only.
export async function updateProfile(userId, { fullName }) {
  const user = await users.setFullName(userId, fullName);
  await audit.log({ userId, action: 'auth.profile_updated', metadata: { fields: ['fullName'] } });
  return profile(user);
}

export async function logout(refreshToken) {
  if (refreshToken) await tokens.consumeRefresh(hashToken(refreshToken));
}

// Creates an activation/reset token. The raw token is delivered by email (not wired yet);
// in non-production it is returned/logged so the flow can be used locally.
export async function createUserLink(db, userId, purpose) {
  const raw = randomToken();
  const hours = purpose === 'activation' ? 72 : 1;
  await tokens.createUserToken(db, userId, purpose, hashToken(raw), new Date(Date.now() + hours * 36e5));
  return raw;
}

export async function forgotPassword(email) {
  const user = await users.findByEmail(email);
  let devToken;
  if (user?.is_active) {
    devToken = await createUserLink(pool, user.id, 'password_reset');
    await audit.log({ userId: user.id, action: 'auth.password_reset_requested' });
    if (!env.isProduction) logger.debug('password reset token issued (dev only)', { userId: user.id });
  }
  return env.isProduction ? {} : { devToken };   // same public response either way
}

// Used for both account activation (first password) and password reset.
export async function resetPassword({ token, password }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = await tokens.consumeUserToken(client, hashToken(token));
    if (!row) throw new HttpError(400, 'This link is invalid or has expired');
    await users.setPassword(client, row.user_id, await hashPassword(password));
    await client.query('COMMIT');
    await tokens.revokeAllRefresh(row.user_id);
    await audit.log({ userId: row.user_id, action: 'auth.password_set' });
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}
