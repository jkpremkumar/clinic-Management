import { Router } from 'express';
import { asyncHandler } from '../utils/httpError.js';
import { validate, validateQuery, validateUuidParam } from '../middleware/validate.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { createPatientSchema, updatePatientSchema, listQuerySchema } from '../validators/patients.js';
import * as c from '../controllers/patients.controller.js';

const r = Router();
r.use(authenticate);
r.post('/', requirePermission('patient:register'), validate(createPatientSchema), asyncHandler(c.create));
r.get('/', requirePermission('patient:read_basic'), validateQuery(listQuerySchema), asyncHandler(c.list));
r.get('/:id', validateUuidParam(), requirePermission('patient:read_basic'), asyncHandler(c.get));
r.patch('/:id', validateUuidParam(), requirePermission('patient:register'), validate(updatePatientSchema), asyncHandler(c.update));
r.delete('/:id', validateUuidParam(), requirePermission('patient:delete'), asyncHandler(c.remove));
r.get('/:id/document', validateUuidParam(), requirePermission('patient:read_medical'), asyncHandler(c.document));
export default r;
