import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import * as users from '../repositories/users.repo.js';
import { demoExpired, expiredError } from '../services/demo.service.js';
import { can } from '../config/permissions.js';

// Verifies the access token, then re-loads user + clinic membership from the DB.
// clinicId NEVER comes from the request: it is always derived from the membership here.
export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Authentication required');
  let payload;
  try { payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] }); }
  catch { throw new HttpError(401, 'Invalid or expired token'); }

  const user = await users.findById(payload.sub);
  if (!user || !user.is_active) throw new HttpError(401, 'Account disabled');
  const membership = user.is_super_admin ? null : await users.findMembership(user.id);
  if (!user.is_super_admin && !membership) throw new HttpError(403, 'No active clinic membership');
  if (demoExpired(membership)) throw expiredError();   // a finished free demo cannot be used any more

  req.auth = {
    userId: user.id, email: user.email, fullName: user.full_name,
    isSuperAdmin: user.is_super_admin,
    clinicId: membership?.clinic_id ?? null, role: membership?.role ?? null, clinicName: membership?.clinic_name ?? null,
  };
  next();
});

export const requireSuperAdmin = (req, _res, next) =>
  req.auth?.isSuperAdmin ? next() : next(new HttpError(403, 'Forbidden'));

export const requirePermission = (permission) => (req, _res, next) =>
  req.auth && !req.auth.isSuperAdmin && can(req.auth.role, permission) ? next() : next(new HttpError(403, 'Forbidden'));
