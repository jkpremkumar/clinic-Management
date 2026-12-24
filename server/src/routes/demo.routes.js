import { Router } from 'express';
import { asyncHandler } from '../utils/httpError.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { buyRequestSchema } from '../validators/schemas.js';
import rateLimit from 'express-rate-limit';
import * as demo from '../services/demo.service.js';

const r = Router();
// Plan and remaining demo allowance for the signed-in clinic (shown in the demo banner).
r.get('/status', authenticate, asyncHandler(async (req, res) => res.json(await demo.status(req.auth))));
// "Buy Clinq" form: saved, and emailed to the sales inbox.
const buyLimiter = rateLimit({ windowMs: 60 * 60_000, limit: process.env.NODE_ENV === 'test' ? 1000 : 5, standardHeaders: true, legacyHeaders: false });
r.post('/buy', authenticate, buyLimiter, validate(buyRequestSchema),
  asyncHandler(async (req, res) => res.status(201).json(await demo.requestPurchase(req.auth, req.body))));
export default r;
