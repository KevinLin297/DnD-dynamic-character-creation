import express from 'express';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import router from '../routes.js';
import { supabase } from '../supabaseAdmin.ts';

const users = { dm: crypto.randomUUID(), player: crypto.randomUUID() };
const characterId = crypto.randomUUID();
const db = new PGlite();
const redis = vi.hoisted(() => ({
  isReady: true, on: vi.fn(), connect: vi.fn(async () => {}), get: vi.fn(), set: vi.fn(),
}));
vi.mock('redis', () => ({ createClient: () => redis }));

vi.mock('../auth/authMiddleware.js', () => ({
  authMiddleware(req, _res, next) { req.user = { id: users[req.get('test-user')] }; next(); },
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: vi.fn() }) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: class {} }));

beforeAll(async () => {
  vi.stubEnv('REDIS_URL', 'redis://test');
  const entries = new Map();
  redis.get.mockImplementation(async key => entries.get(key));
  redis.set.mockImplementation(async (key, value) => entries.set(key, value));
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create table public.players(id uuid primary key, user_id uuid references auth.users);
    grant select, update on public.players to service_role;
    create schema realtime;
    create table public.broadcasts(payload jsonb, event text, topic text, private boolean);
    grant select on public.broadcasts to service_role;
    create function realtime.send(jsonb, text, text, boolean) returns void language sql as
      'insert into public.broadcasts values ($1, $2, $3, $4)';
  `);
  await db.exec(await readFile(new URL('../../supabase/migrations/202612130001_game_sessions.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612130002_session_updates.sql', import.meta.url), 'utf8'));
  await db.query('insert into auth.users values ($1), ($2)', Object.values(users));
  await db.query('insert into public.players values ($1, $2)', [characterId, users.player]);
  await db.exec('set role service_role');
  supabase.rpc.mockImplementation(async (name, args) => {
    const params = Object.keys(args).map((arg, i) => `${arg} => $${i + 1}`);
    try {
      const { rows } = await db.query(`select public.${name}(${params.join(', ')}) as data`, Object.values(args));
      return rows[0];
    } catch (error) {
      return { error };
    }
  });
}, 30000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.close();
});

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
    expect((await request('POST', '/join', 'dm', { joinCode, characterId })).status).toBe(404);
    const joined = await request('POST', '/join', 'player', { joinCode, characterId });
    expect(await joined.json()).toEqual({ sessionId });
    expect((await request('POST', '/join', 'player', { joinCode, characterId })).status).toBe(200);
    const other = await (await request('POST', '', 'dm')).json();
    expect((await request('POST', '/join', 'player', { joinCode: other.joinCode, characterId })).status).toBe(409);
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ joinCode, characterIds: [characterId] });
    expect(await (await request('GET', path, 'player')).json()).toEqual({
      sessionId, viewer: { role: 'player', characterId }, characterIds: [characterId],
    });
    expect(redis.set).toHaveBeenCalledTimes(1);
    redis.get.mockRejectedValueOnce(new Error('Cache unavailable'));
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ characterIds: [characterId] });
    expect((await request('DELETE', path, 'player')).status).toBe(403);
    expect((await request('DELETE', path + '/members/me', 'dm')).status).toBe(403);
    expect((await request('DELETE', path + '/members/me', 'player')).status).toBe(204);
    expect((await request('GET', path, 'player')).status).toBe(403);
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ characterIds: [] });
    expect((await request('DELETE', path, 'dm')).status).toBe(204);
    expect((await request('GET', path, 'dm')).status).toBe(404);
    const { rows } = await db.query('select * from public.broadcasts');
    expect(rows).toEqual(Array(3).fill({
      payload: { sessionId }, event: 'changed', topic: 'game-session-updates', private: true,
    }));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
