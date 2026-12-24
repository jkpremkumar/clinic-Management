import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../utils/httpError.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { loginSchema, googleSchema, forgotSchema, resetSchema, changePasswordSchema, updateProfileSchema } from '../validators/schemas.js';
import * as c from '../controllers/auth.controller.js';

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 20, standardHeaders: true, legacyHeaders: false });
// Page reloads call /refresh, so it gets its own, much larger allowance than the credential endpoints.
const refreshLimiter = rateLimit({ windowMs: 15 * 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 200, standardHeaders: true, legacyHeaders: false });
const r = Router();
r.post('/login', limiter, validate(loginSchema), asyncHandler(c.login));
r.post('/refresh', refreshLimiter, asyncHandler(c.refresh));
// Free demo: "Continue with Google" through Clerk; body { token } is the Clerk session token
r.post('/google', limiter, validate(googleSchema), asyncHandler(c.google));
r.post('/logout', asyncHandler(c.logout));
r.post('/change-password', authenticate, limiter, validate(changePasswordSchema), asyncHandler(c.changePassword));
r.patch('/me', authenticate, validate(updateProfileSchema), asyncHandler(c.updateProfile));
r.get('/me', authenticate, asyncHandler(c.me));
r.post('/forgot-password', limiter, validate(forgotSchema), asyncHandler(c.forgotPassword));
r.post('/reset-password', limiter, validate(resetSchema), asyncHandler(c.resetPassword));
export default r;
