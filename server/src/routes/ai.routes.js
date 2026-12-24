import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../utils/httpError.js';
import { validate, validateUuidParam } from '../middleware/validate.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as c from '../controllers/ai.controller.js';

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Type a question').max(2000, 'Question is too long'),
  sessionId: z.string().uuid().optional(),
}).strict();

// Doctor-only, enforced here on every route (the UI hiding is cosmetic).
const r = Router();
r.use(authenticate, requirePermission('ai:use'));
const limiter = rateLimit({ windowMs: 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 20, keyGenerator: (req) => req.auth.userId, standardHeaders: true, legacyHeaders: false });
r.get('/status', asyncHandler(c.status));
// Reference books (PDFs). The file is sent as the raw request body: Content-Type application/pdf, name in ?name=
const uploadLimiter = rateLimit({ windowMs: 60 * 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 20, keyGenerator: (req) => req.auth.userId, standardHeaders: true, legacyHeaders: false });
r.get('/documents', asyncHandler(c.listBooks));
r.post('/documents', uploadLimiter, express.raw({ type: 'application/pdf', limit: '100mb' }), asyncHandler(c.uploadBook));
r.patch('/documents/:id', validateUuidParam(), validate(z.object({ active: z.boolean() }).strict()), asyncHandler(c.setBookActive));
r.delete('/documents/:id', validateUuidParam(), asyncHandler(c.deleteBook));
r.post('/chat', limiter, validate(chatSchema), asyncHandler(c.chat));
r.get('/sessions', asyncHandler(c.sessions));
r.get('/sessions/:id/messages', validateUuidParam(), asyncHandler(c.messages));
r.delete('/sessions/:id', validateUuidParam(), asyncHandler(c.deleteSession));
export default r;
