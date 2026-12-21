import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/httpError.js';
import { validateQuery } from '../middleware/validate.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as c from '../controllers/reports.controller.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM');
const filterSchema = z.object({
  month: month.optional(),
  status: z.enum(['Active', 'Follow-up', 'Inactive']).optional(),
  search: z.string().trim().max(100).optional(),
});
const monthlySchema = z.object({ months: z.coerce.number().int().min(1).max(36).default(12) });

// Doctor-only, enforced on every route.
const r = Router();
r.use(authenticate, requirePermission('reports:read'));
r.get('/summary', asyncHandler(c.summary));
r.get('/monthly', validateQuery(monthlySchema), asyncHandler(c.monthly));
r.get('/patient-registrations', validateQuery(filterSchema), asyncHandler(c.registrations));
r.get('/patient-registrations/export', validateQuery(filterSchema), asyncHandler(c.exportCsv));
export default r;
