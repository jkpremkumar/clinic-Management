import { HttpError } from '../utils/httpError.js';

export const validate = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return next(new HttpError(400, parsed.error.issues.map((i) => i.message).join('; ')));
  req.body = parsed.data;
  next();
};

export const validateQuery = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) return next(new HttpError(400, parsed.error.issues.map((i) => i.message).join('; ')));
  req.query = parsed.data;
  next();
};

// Rejects malformed ids before they reach the database.
export const validateUuidParam = (name = 'id') => (req, _res, next) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params[name])
    ? next() : next(new HttpError(404, 'Not found'));
