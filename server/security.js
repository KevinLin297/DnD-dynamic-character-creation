import { quotaStore } from './services/quotaStore.js';
import { rateLimit } from 'express-rate-limit';

const origins = new Set((process.env.TRUSTED_ORIGINS || 'https://dnd-creator.me,http://localhost:5173,http://localhost')
  .split(',').map(value => value.trim()).filter(Boolean).map(value => new URL(value).origin));

export const allowed = origin => !origin || origins.has(origin);
export const corsOptions = {
  origin: (origin, callback) => callback(null, allowed(origin)),
  optionsSuccessStatus: 200,
};

export function accountLimit(scope, limit) {
  return rateLimit({
    store: quotaStore(scope), windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    keyGenerator: req => req.user.id,
    message: { error: 'Too many requests. Please try again later.' },
  });
}

export function safeError(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error.status === 413) return res.status(413).json({ error: 'Request too large' });
  if (error.status === 400) return res.status(400).json({ error: 'Invalid request' });
  return res.status(500).json({ error: 'An unexpected error occurred' });
}
