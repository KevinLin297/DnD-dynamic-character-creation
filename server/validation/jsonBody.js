import express from 'express';

const aggregate = express.json({ limit: '2mb' });
const ordinary = express.json();
export function jsonBody(req, res, next) {
  const large = (req.method === 'POST' && /^\/(players|npcs)(\/generation\/background)?\/?$/i.test(req.path))
    || (['PUT','PATCH'].includes(req.method) && /^\/(players|npcs)\/[a-f0-9-]+\/?$/i.test(req.path));
  return (large ? aggregate : ordinary)(req, res, next);
}
