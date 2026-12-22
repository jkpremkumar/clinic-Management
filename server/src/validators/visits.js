import { z } from 'zod';

const blank = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const opt = (max) => z.preprocess(blank, z.string().trim().max(max).optional());
const date = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional());

export const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const medicine = z.object({
  name: z.string().trim().min(1, 'Enter the medicine name').max(200),
  strength: opt(100), dosage: opt(300), duration: opt(100), instructions: opt(2000),
  quantity: opt(60), morning: opt(60), noon: opt(60), night: opt(60),
}).strict();

const fields = {
  visitDate: date,
  visitType: z.enum(['Consultation', 'Follow-up']),
  symptoms: opt(4000),
  clinicalNotes: opt(4000),
  followUpDate: date,
  medicines: z.array(medicine).max(10),
};

const noFuture = (o) => !o.visitDate || o.visitDate <= todayIST();
const msg = { message: 'Visit date cannot be in the future', path: ['visitDate'] };

export const createVisitSchema = z.object({ ...fields, visitType: fields.visitType.default('Consultation'), medicines: fields.medicines.default([]) })
  .strict().refine(noFuture, msg)
  .refine((o) => o.medicines.length > 0 || o.symptoms || o.clinicalNotes, 'Enter a medicine, symptoms or notes for this visit');
export const updateVisitSchema = z.object(fields).partial().strict().refine(noFuture, msg)
  .refine((o) => Object.keys(o).length > 0, 'Nothing to update');
