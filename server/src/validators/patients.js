import { z } from 'zod';

// 'ravi kumar' -> 'Ravi Kumar', 'r.k. sharma' -> 'R.K. Sharma'. Only first letters change; the rest stays as typed.
export const capitalizeName = (v) => v.replace(/\s+/g, ' ').replace(/(^|[\s.'-])(\p{Ll})/gu, (_, sep, ch) => sep + ch.toUpperCase());

const blankToUndef = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optStr = (max) => z.preprocess(blankToUndef, z.string().trim().max(max).optional());

const fields = {
  fullName: z.string().trim().min(2, 'Name is required').max(120).transform(capitalizeName),
  phone: z.preprocess(blankToUndef, z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number').optional()),
  age: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().int().min(0).max(120).optional()),
  dateOfBirth: z.preprocess(blankToUndef, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional()),
  gender: z.preprocess(blankToUndef, z.enum(['Female', 'Male', 'Other']).optional()),
  address: optStr(300),
  reportedIssue: z.string().trim().min(1, 'Reported issue is required').max(4000),
  notes: optStr(4000),
  status: z.enum(['Active', 'Follow-up', 'Inactive']),
};

export const createPatientSchema = z.object({ ...fields, status: fields.status.default('Active') }).strict();
export const updatePatientSchema = z.object(fields).partial().strict()
  .refine((o) => Object.keys(o).length > 0, 'Nothing to update');

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['Active', 'Follow-up', 'Inactive']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
