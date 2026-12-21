import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../utils/httpError.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { loginSchema, forgotSchema, resetSchema } from '../validators/schemas.js';
import * as c from '../controllers/auth.controller.js';

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 20, standardHeaders: true, legacyHeaders: false });
const r = Router();
r.post('/login', limiter, validate(loginSchema), asyncHandler(c.login));
r.post('/refresh', limiter, asyncHandler(c.refresh));
r.post('/logout', asyncHandler(c.logout));
r.get('/me', authenticate, asyncHandler(c.me));
r.post('/forgot-password', limiter, validate(forgotSchema), asyncHandler(c.forgotPassword));
r.post('/reset-password', limiter, validate(resetSchema), asyncHandler(c.resetPassword));
export default r;
