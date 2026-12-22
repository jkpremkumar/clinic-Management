import { z } from 'zod';

const password = z.string().min(10, 'Password must be at least 10 characters').max(128)
  .regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number');

export const loginSchema = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(1).max(128) });
export const forgotSchema = z.object({ email: z.string().email().toLowerCase() });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });
export const createClinicSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  email: z.string().email().optional(),
  address: z.string().trim().max(300).optional(),
  doctor: z.object({ fullName: z.string().trim().min(2).max(120), email: z.string().email().toLowerCase(), phone: z.string().trim().max(30).optional() }),
});
// Empty strings are allowed on update so phone/email/address can be cleared.
export const updateClinicSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.literal(''), z.string().trim().email().max(200)]).optional(),
  address: z.string().trim().max(300).optional(),
  letterhead: z.string().trim().max(1000).optional(),
}).strict();
export const updateProfileSchema = z.object({ fullName: z.string().trim().min(2, 'Enter your name').max(120) }).strict();
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }).strict();
