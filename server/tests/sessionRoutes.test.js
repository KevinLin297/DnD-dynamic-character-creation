import express from 'express';
import { once } from 'node:events';
import { expect, it, vi } from 'vitest';
import router from '../routes.js';

vi.mock('../auth/authMiddleware.js', () => ({
  authMiddleware(req, _res, next) { req.user = { id: req.get('test-user') }; next(); },
}));
vi.mock('../services/infoAccess.js', () => ({ checkInfoAccess: vi.fn(() => ({ id: 'owned' })) }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: class {} }));

it('creates, joins, snapshots, leaves and ends through the session routes', async () => {
  const app = express();
  app.use(express.json(), router);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const request = (method, path, user, body) => fetch(
      `http://127.0.0.1:${server.address().port}/sessions${path}`,
      { method, headers: { 'test-user': user, 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    );
    const created = await request('POST', '', 'dm');
    expect(created.status).toBe(201);
    const { sessionId, joinCode } = await created.json();
    const path = `/${sessionId}`;
    const characterId = '98c3b878-536f-4b82-b93e-e7ba8ee42194';
    const joined = await request('POST', '/join', 'player', { joinCode, characterId });
    expect(await joined.json()).toEqual({ sessionId });
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ joinCode, characterIds: [characterId] });
    expect(await (await request('GET', path, 'player')).json()).toEqual({
      sessionId, viewer: { role: 'player', characterId }, characterIds: [characterId],
    });
    expect((await request('DELETE', path, 'player')).status).toBe(403);
    expect((await request('DELETE', path + '/members/me', 'dm')).status).toBe(403);
    expect((await request('DELETE', path + '/members/me', 'player')).status).toBe(204);
    expect((await request('GET', path, 'player')).status).toBe(403);
    expect((await request('DELETE', path, 'dm')).status).toBe(204);
    expect((await request('GET', path, 'dm')).status).toBe(404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
