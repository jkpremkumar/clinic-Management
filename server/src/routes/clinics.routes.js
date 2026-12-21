import { Router } from 'express';
import { asyncHandler } from '../utils/httpError.js';
import { validate } from '../middleware/validate.js';
import { authenticate, requireSuperAdmin, requirePermission } from '../middleware/auth.js';
import { createClinicSchema, updateClinicSchema } from '../validators/schemas.js';
import * as c from '../controllers/clinics.controller.js';

const r = Router();
r.use(authenticate);
r.post('/', requireSuperAdmin, validate(createClinicSchema), asyncHandler(c.create));
r.get('/current', requirePermission('clinic:read'), asyncHandler(c.current));
r.patch('/:id', validate(updateClinicSchema), (req, res, next) =>
  (req.auth.isSuperAdmin ? next() : requirePermission('clinic:update')(req, res, next)), asyncHandler(c.update));
export default r;
