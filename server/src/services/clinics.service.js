import { pool } from '../database/pool.js';
import { HttpError } from '../utils/httpError.js';
import * as clinics from '../repositories/clinics.repo.js';
import * as users from '../repositories/users.repo.js';
import * as audit from '../repositories/audit.repo.js';
import { createUserLink } from './auth.service.js';
import { env } from '../config/env.js';

// Super admin: creates the clinic and its first doctor (activated via emailed link).
export async function createClinic(input, actor) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (await users.findByEmail(input.doctor.email)) throw new HttpError(409, 'A user with this email already exists');
    const clinic = await clinics.create(client, input);
    const doctor = await users.create(client, { email: input.doctor.email, fullName: input.doctor.fullName, phone: input.doctor.phone });
    await users.addMember(client, { clinicId: clinic.id, userId: doctor.id, role: 'doctor' });
    const token = await createUserLink(client, doctor.id, 'activation');
    await client.query('COMMIT');
    await audit.log({ clinicId: clinic.id, userId: actor.userId, action: 'clinic.create', entity: 'clinic', entityId: clinic.id });
    return { clinic, doctorId: doctor.id, ...(env.isProduction ? {} : { devActivationToken: token }) };
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}

export async function getCurrent(auth) {
  const c = await clinics.findById(auth.clinicId);
  if (!c) throw new HttpError(404, 'Clinic not found');
  return c;
}

// :id from the URL is only compared against the authenticated clinic; it is never trusted.
export async function updateClinic(id, fields, auth) {
  if (!auth.isSuperAdmin && id !== auth.clinicId) throw new HttpError(404, 'Clinic not found');
  const c = await clinics.update(id, fields);
  if (!c) throw new HttpError(404, 'Clinic not found');
  await audit.log({ clinicId: id, userId: auth.userId, action: 'clinic.update', entity: 'clinic', entityId: id, metadata: { fields: Object.keys(fields) } });
  return c;
}
