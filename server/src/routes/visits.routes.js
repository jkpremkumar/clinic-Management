import { Router } from 'express';
import { asyncHandler } from '../utils/httpError.js';
import { validate, validateUuidParam } from '../middleware/validate.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { createVisitSchema, updateVisitSchema } from '../validators/visits.js';
import * as c from '../controllers/visits.controller.js';

// Mounted at /api/patients/:id/visits. Medical records: doctor only.
const r = Router({ mergeParams: true });
r.use(authenticate, requirePermission('visit:write'), validateUuidParam('id'));
r.post('/', validate(createVisitSchema), asyncHandler(c.create));
r.get('/', asyncHandler(c.list));
r.get('/:visitId', validateUuidParam('visitId'), asyncHandler(c.get));
r.patch('/:visitId', validateUuidParam('visitId'), validate(updateVisitSchema), asyncHandler(c.update));
export default r;
