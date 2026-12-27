import express from 'express';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import router from '../routes.js';
import { sessionServiceInstance as sessions } from '../services/sessions.js';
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
    create table public.players(id uuid primary key, user_id uuid references auth.users, name text default 'Player', current_hp integer default 10, max_hp integer default 10, classes text[] default '{Wizard}', spell_slots jsonb default '{"1":2}');
    create table public.npcs(id uuid primary key, user_id uuid, name text, current_hp integer, max_hp integer, type text default 'Non-Player Ally', classes text[] default '{Wizard}', spell_slots jsonb default '{"1":1}');
    grant select, update on public.npcs to service_role;
    grant select, update on public.players to service_role;
    create table public.items(id bigint generated always as identity, player_id uuid references public.players(id),
      name text not null, item_type text not null, description text not null, quantity integer default 1);
    grant select,insert,delete on public.items to service_role;
    create schema realtime;
    create table public.broadcasts(payload jsonb, event text, topic text, private boolean);
    grant select on public.broadcasts to service_role;
    create function realtime.send(jsonb, text, text, boolean) returns void language sql as
      'insert into public.broadcasts values ($1, $2, $3, $4)';
  `);
  await db.exec(await readFile(new URL('../../supabase/migrations/202612130001_game_sessions.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612130002_session_updates.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612150001_encounters.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612150002_resume_session.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612180001_session_map.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612180002_session_memberships.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612180003_turn_resources_and_icons.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612180004_encounter_npc_sheets.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612190001_combat_rules.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612190002_individual_turns.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612240002_death_save_turns.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612240003_session_terrain.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/202612270001_biomes_and_spells.sql', import.meta.url), 'utf8'));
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

beforeEach(() => {
  redis.get.mockClear();
  redis.set.mockClear();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.close();
});

it('scopes encounter targets, serializes turns and preserves imported NPCs', async () => {
  const otherUser = crypto.randomUUID();
  const otherCharacter = crypto.randomUUID();
  const npc = crypto.randomUUID();
  await db.exec('reset role');
  await db.query('insert into auth.users values ($1)', [otherUser]);
  await db.query('insert into public.players(id,user_id) values ($1,$2)', [otherCharacter,otherUser]);
  await db.query("insert into public.npcs values ($1,$2,'Scout',8,10)", [npc,users.dm]);
  await db.exec('set role service_role');
  const { rows: [{ s }] } = await db.query('select public.create_game_session($1) s', [users.dm]);
  // Fixed open board for the original six-square range and initiative assertions.
  await db.query("update game_sessions.sessions set terrain='{\"blocked\":[],\"items\":[]}' where id=$1",[s.sessionId]);
  await db.query('select public.join_game_session($1,$2,$3)', [users.player,s.joinCode,characterId]);
  await db.query('select public.join_game_session($1,$2,$3)', [otherUser,s.joinCode,otherCharacter]);
  const snapshot = async () => (await db.query('select public.read_game_session($1,$2,null) s', [s.sessionId,users.dm])).rows[0].s.encounter;
  const send = (user, token, command) => db.query('select public.session_encounter($1,$2,$3)', [s.sessionId,user,{ token,...command }]);
  let view = await snapshot();
  await expect(send(users.player,view.token,{ type:'spawn', name:'Goblin', hp:7 })).rejects.toMatchObject({code:'PT403'});
  await send(users.dm,view.token,{ type:'spawn', name:'Goblin', hp:7 });
  await send(users.dm,view.token,{ type:'import', npcId:npc });
  await send(users.dm,view.token,{ type:'start' });
  view = await snapshot();
  expect(view).toMatchObject({round:1, turn:characterId});
  const enemy = view.enemies.find(entry => entry.name === 'Scout');
  expect(enemy).toMatchObject({sourceNpcId:npc,disposition:'friendly'});
  const playerView = async () => (await db.query('select public.read_game_session($1,$2,null) s', [s.sessionId,users.player])).rows[0].s.encounter;
  expect((await playerView()).enemies.find(entry => entry.id === enemy.id)).not.toHaveProperty('sourceNpcId');
  const change = {type:'disposition',targetId:enemy.id,disposition:'neutral'};
  await expect(send(users.player,view.token,change)).rejects.toMatchObject({code:'PT403'});
  await expect(send(users.dm,view.token,{...change,targetId:npc})).rejects.toMatchObject({code:'PT404'});
  await send(users.dm,view.token,change);
  expect((await playerView()).enemies.find(entry => entry.id === enemy.id).disposition).toBe('neutral');
  const heal = {type:'heal_npc',targetId:enemy.id,amount:20};
  await expect(send(users.player,view.token,heal)).rejects.toMatchObject({code:'PT403'});
  await expect(send(users.dm,view.token,heal)).rejects.toMatchObject({code:'PT409'});
  const move = { type: 'move', targetId: characterId, cell: 0 };
  expect(new Set([...view.players, ...view.enemies].map(entry => entry.cell)).size).toBe(4);
  await expect(send(otherUser, view.token, move)).rejects.toMatchObject({code:'PT403'});
  await expect(send(otherUser, view.token, {...move, targetId:otherCharacter})).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player, view.token, {...move, targetId:enemy.id})).rejects.toMatchObject({code:'PT403'});
  const icon = { type: 'icon', icon: 'shield', targetId: characterId };
  await expect(send(otherUser, view.token, icon)).rejects.toMatchObject({code:'PT403'});
  await expect(send(users.player, view.token, {...icon, targetId:null})).rejects.toMatchObject({code:'PT403'});
  await expect(send(users.player, view.token, {...icon, targetId:enemy.id})).rejects.toMatchObject({code:'PT403'});
  await send(users.player, view.token, icon);
  await send(users.dm, view.token, {...icon, targetId:null, icon:'sun'});
  await send(users.dm, view.token, {...icon, targetId:enemy.id, icon:'moon'});
  expect((await snapshot()).players[0].icon).toBe('shield');
  expect((await snapshot()).enemies.find(entry => entry.id === enemy.id).icon).toBe('moon');
  expect(await snapshot()).toMatchObject({dmIcon:'sun', moveUsed:false, actionUsed:false});
  await expect(send(users.player, view.token, {...move, cell:enemy.cell})).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player, crypto.randomUUID(), move)).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player, view.token, {...move,cell:191})).rejects.toMatchObject({code:'PT409'});
  await send(users.player, view.token, move);
  await expect(send(users.dm, view.token, {...move, targetId:enemy.id})).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player, view.token, {...move, cell:1})).rejects.toMatchObject({code:'PT409'});
  expect((await snapshot()).players[0].cell).toBe(0);
  expect(await snapshot()).toMatchObject({moveUsed:true,actionUsed:false});
  const damage = {type:'damage', targetKind:'npcs', targetId:enemy.id, amount:3};
  await expect(send(otherUser,view.token,damage)).rejects.toMatchObject({code:'PT409'});
  await expect(db.query('update public.players set current_hp=9 where id=$1',[otherCharacter])).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player,view.token,{...damage,targetId:npc})).rejects.toMatchObject({code:'PT404'});
  await expect(send(users.player,view.token,{...damage,attack:'blade'})).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player,view.token,{...damage,amount:9})).rejects.toMatchObject({code:'PT409'});
  await expect(send(users.player,view.token,{...damage,attack:'storm',slot:'2'})).rejects.toMatchObject({code:'PT409'});
  await send(users.player,view.token,damage);
  expect((await snapshot()).enemies.find(entry => entry.id === enemy.id).hp).toBe(5);
  expect((await db.query('select current_hp from public.npcs where id=$1',[npc])).rows[0].current_hp).toBe(8);
  await expect(send(users.player,view.token,{...damage,targetKind:'players',targetId:otherCharacter})).rejects.toMatchObject({code:'PT409'});
  expect(await snapshot()).toMatchObject({moveUsed:true,actionUsed:true});
  await expect(db.query('update public.players set current_hp=11 where id=$1',[characterId])).rejects.toMatchObject({code:'PT409'});
  await send(users.player,view.token,{type:'next'});
  await expect(send(users.player,view.token,{type:'next'})).rejects.toMatchObject({code:'PT409'});
  view = await snapshot();
  expect(view).toMatchObject({turn:otherCharacter,moveUsed:false,actionUsed:false});
  await send(otherUser,view.token,{type:'action'});
  await expect(send(otherUser,view.token,damage)).rejects.toMatchObject({code:'PT409'});
  await db.query('select public.leave_game_session($1,$2)',[s.sessionId,otherUser]);
  view = await snapshot();
  expect(view).toMatchObject({turn:null,moveUsed:false,actionUsed:false});
  await expect(send(users.dm,view.token,{...move, cell:1})).rejects.toMatchObject({code:'PT403'});
  const goblin = view.enemies.find(entry => entry.id !== enemy.id);
  expect(view.npcTurn).toBe(goblin.id);
  await expect(send(users.dm,view.token,{...move,targetId:enemy.id,cell:159})).rejects.toMatchObject({code:'PT409'});
  await send(users.dm,view.token,{...move,targetId:goblin.id,cell:91});
  await send(users.dm,view.token,{type:'action'});
  await send(users.dm,view.token,{type:'next'});
  view = await snapshot();
  expect(view).toMatchObject({npcTurn:enemy.id,moveUsed:false,actionUsed:false});
  await send(users.dm,view.token,{...move, targetId:enemy.id, cell:159});
  await expect(send(users.dm,view.token,{...move, targetId:goblin.id, cell:1})).rejects.toMatchObject({code:'PT409'});
  expect(view.enemies.find(e => e.id === enemy.id).classes).toEqual(['Wizard']);
  expect((await playerView()).enemies.find(e => e.id === enemy.id)).not.toHaveProperty('classes');
  await expect(send(users.dm,view.token,{...damage,actorId:enemy.id,attack:'echo',slot:'1',targetKind:'players',targetId:characterId})).rejects.toMatchObject({code:'PT409'});
  await send(users.dm,view.token,{...damage,actorId:enemy.id,attack:'storm',slot:'1',targetKind:'players',targetId:characterId});
  expect((await snapshot()).players[0].hp).toBe(7);
  await expect(send(users.dm,view.token,{type:'action'})).rejects.toMatchObject({code:'PT409'});
  await send(users.dm,view.token,{type:'next'});
  view = await snapshot();
  expect(view).toMatchObject({round:2,turn:characterId,moveUsed:false,actionUsed:false});
  await db.query('update public.players set current_hp=10 where id=$1',[characterId]);
  expect((await snapshot()).actionUsed).toBe(true);
  await expect(db.query('update public.players set spell_slots=$1 where id=$2',[{'1':1},characterId])).rejects.toMatchObject({code:'PT409'});
  await send(users.player,view.token,{type:'next'});
  view = await snapshot();
  await send(users.dm,view.token,{type:'next'});
  view = await snapshot();
  await send(users.dm,view.token,heal);
  expect((await snapshot()).enemies.find(entry => entry.id === enemy.id).hp).toBe(10);
  await expect(send(users.dm,view.token,{type:'action'})).rejects.toMatchObject({code:'PT409'});
  expect((await db.query('select current_hp from public.npcs where id=$1',[npc])).rows[0].current_hp).toBe(8);
  await send(users.dm,view.token,{type:'next'});
  await expect(send(users.player, (await snapshot()).token, {...damage,attack:'echo',slot:'1'})).rejects.toMatchObject({code:'PT409'});
  await send(users.player, (await snapshot()).token, {...damage,attack:'storm',slot:'1'});
  expect((await db.query('select spell_slots from public.players where id=$1',[characterId])).rows[0].spell_slots).toEqual({'1':1});
  await expect(db.query('update public.players set spell_slots=$1 where id=$2',[{'1':2},characterId])).rejects.toMatchObject({code:'PT409'});
  view = await snapshot();
  expect(view.actionUsed).toBe(true);
  await send(users.dm,view.token,{type:'finish'});
  expect((await snapshot()).npcTurn).toBeNull();
  view = await snapshot();
  expect(view).toMatchObject({round:0,enemies:[],moveUsed:false,actionUsed:false});
  await send(users.player,view.token,{...move,cell:1});
  await send(users.player,view.token,{...move,cell:2});
  await db.query('select public.end_game_session($1,$2)',[s.sessionId,users.dm]);
  await db.query('update public.npcs set user_id=$1 where id=$2',[users.player,npc]);
  const cast = (attack='rift') => db.query("select public.attack_owned_target($1,$2,'players',$3,'npcs',4,'1',$4) result", [users.player,characterId,npc,attack]);
  await expect(cast('echo')).rejects.toMatchObject({code:'PT409'});
  expect((await cast()).rows[0].result).toMatchObject({actor:{spell_slots:{'1':0}},target:{current_hp:4}});
  await expect(cast()).rejects.toMatchObject({code:'PT409'});
  expect((await db.query('select current_hp from public.npcs where id=$1',[npc])).rows[0].current_hp).toBe(4);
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
    expect(await (await request('GET', '', 'player')).json()).toEqual([
      { sessionId, role: 'player', characterId, name: 'Player' },
    ]);
    expect(await (await request('GET', '', 'dm')).json()).toEqual([{ sessionId, role: 'dm', joinCode }]);
    const other = await (await request('POST', '', 'dm')).json();
    expect((await request('POST', '/join', 'player', { joinCode: other.joinCode, characterId })).status).toBe(409);
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ joinCode, characterIds: [characterId] });
    const playerView = await (await request('GET', path, 'player')).json();
    expect(await (await request('POST', path + '/resume', 'dm')).json()).toEqual({ sessionId });
    expect((await request('POST', path + '/resume', 'player')).status).toBe(404);
    expect(playerView).not.toHaveProperty('joinCode');
    expect(playerView).toMatchObject({
      sessionId, viewer: { role: 'player', characterId }, characterIds: [characterId],
    });
    expect(redis.set).toHaveBeenCalledTimes(1);
    const encounterPath = path + '/encounter';
    expect((await request('POST', encounterPath, 'dm', { type: 'spawn', token: playerView.encounter.token, name: 'Goblin', hp: -1 })).status).toBe(400);
    expect((await request('POST', encounterPath, 'player', { type: 'start', token: playerView.encounter.token })).status).toBe(403);
    const move = { type: 'move', targetId: characterId, token: playerView.encounter.token };
    expect((await request('POST', encounterPath, 'player', {...move, cell:192})).status).toBe(400);
    expect((await request('POST', encounterPath, 'player', {...move, cell:48})).status).toBe(204);
    expect((await (await request('GET', path, 'dm')).json()).encounter.players[0].cell).toBe(48);
    expect((await request('POST', encounterPath, 'dm', { type: 'spawn', token: move.token, name: 'Wolf', hp: 11 })).status).toBe(204);
    const enemy = (await (await request('GET', path, 'dm')).json()).encounter.enemies[0];
    const attack = { type:'damage',actorId:characterId,attack:'bow',targetId:enemy.id,targetKind:'npcs',token:move.token };
    expect((await request('POST', encounterPath, 'player', {...attack,amount:1})).status).toBe(400);
    const hit = await request('POST', encounterPath, 'player', attack);
    expect(hit.status).toBe(200);
    const { amount } = await hit.json();
    expect(amount).toBeGreaterThanOrEqual(1);
    expect(amount).toBeLessThanOrEqual(8);
    expect((await (await request('GET', path, 'player')).json()).encounter.enemies[0].hp).toBe(11-amount);
    const setIcon = { type:'icon', targetId:enemy.id, icon:'star', token:move.token };
    expect((await request('POST', encounterPath, 'dm', {...setIcon,icon:'invalid'})).status).toBe(400);
    expect((await request('POST', encounterPath, 'player', setIcon)).status).toBe(403);
    expect((await request('POST', encounterPath, 'dm', setIcon)).status).toBe(204);
    expect((await (await request('GET', path, 'player')).json()).encounter.enemies[0].icon).toBe('star');
    const enemyMove = { ...move, targetId: enemy.id, cell: 0 };
    expect((await request('POST', encounterPath, 'player', enemyMove)).status).toBe(403);
    expect((await request('POST', encounterPath, 'dm', enemyMove)).status).toBe(204);
    expect((await (await request('GET', path, 'player')).json()).encounter.enemies[0].cell).toBe(0);
    redis.get.mockRejectedValueOnce(new Error('Cache unavailable'));
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ characterIds: [characterId] });
    expect((await request('DELETE', path, 'player')).status).toBe(403);
    expect((await request('DELETE', path + '/members/me', 'dm')).status).toBe(403);
    expect((await request('DELETE', path + '/members/me', 'player')).status).toBe(204);
    expect((await request('GET', path, 'player')).status).toBe(403);
    expect(await (await request('GET', path, 'dm')).json()).toMatchObject({ characterIds: [] });
    expect(await (await request('GET', '', 'player')).json()).toEqual([]);
    expect((await request('POST', '/join', 'player', { joinCode: other.joinCode, characterId })).status).toBe(200);
    expect((await request('DELETE', '/' + other.sessionId, 'dm')).status).toBe(204);
    expect(await (await request('GET', '', 'player')).json()).toEqual([]);
    expect((await request('POST', '/join', 'player', { joinCode, characterId })).status).toBe(200);
    expect((await request('DELETE', path, 'dm')).status).toBe(204);
    expect(await (await request('GET', '', 'player')).json()).toEqual([]);
    expect((await request('POST', path + '/resume', 'dm')).status).toBe(404);
    expect((await request('GET', path, 'dm')).status).toBe(404);
    const { rows } = await db.query("select * from public.broadcasts where payload->>'sessionId'=$1", [sessionId]);
    expect(rows).toEqual(Array(9).fill({
      payload: { sessionId }, event: 'changed', topic: 'game-session-updates', private: true,
    }));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

it('invalidates a cached roster after direct membership and session deletions', async () => {
  const { sessionId, joinCode } = await sessions.createSession(users.dm);
  try {
    await sessions.joinSession(users.player, joinCode, characterId);
    expect((await sessions.getSnapshot(sessionId, users.dm)).characterIds).toEqual([characterId]);
    expect((await sessions.getSnapshot(sessionId, users.player)).characterIds).toEqual([characterId]);
    expect(redis.set).toHaveBeenCalledOnce();

    await db.query('delete from game_sessions.members where session_id = $1 and character_id = $2',
      [sessionId, characterId]);
    await expect(sessions.getSnapshot(sessionId, users.player)).rejects.toMatchObject({ status: 403 });
    const empty = await sessions.getSnapshot(sessionId, users.dm);
    expect(empty.characterIds).toEqual([]);
    expect(empty.encounter.players).toEqual([]);
    expect(await sessions.listSessions(users.player)).toEqual([]);

    await sessions.joinSession(users.player, joinCode, characterId);
    expect((await sessions.getSnapshot(sessionId, users.player)).characterIds).toEqual([characterId]);
    await db.query('delete from game_sessions.sessions where id = $1', [sessionId]);
    await expect(sessions.getSnapshot(sessionId, users.player)).rejects.toMatchObject({ status: 404 });
    expect(await sessions.listSessions(users.player)).toEqual([]);
    const rows = await db.query('select character_id from game_sessions.members where character_id = $1', [characterId]);
    expect(rows.rows).toEqual([]);
  } finally {
    await db.query('delete from game_sessions.sessions where id = $1', [sessionId]);
  }
});

it('locks corpses, skips their turns and persists one death save per turn', async () => {
  await db.exec('set role service_role');
  const { sessionId, joinCode } = await sessions.createSession(users.dm);
  await sessions.joinSession(users.player, joinCode, characterId);
  const view = async () => (await sessions.getSnapshot(sessionId, users.dm)).encounter;
  const send = async (user, command) => sessions.encounter(sessionId, user, {token:(await view()).token, ...command});
  const save = async roll => db.query('select public.player_death_save($1,$2,$3,$4) p',
    [users.player,characterId,(await view()).token,roll]);
  try {
    await send(users.dm, {type:'spawn', name:'Scout', hp:1, disposition:'neutral'});
    const targetId = (await view()).enemies[0].id;
    await send(users.player, {type:'damage',attack:'bow',amount:1,targetId,targetKind:'npcs'});
    expect((await view()).enemies[0].hp).toBe(0);
    for (const command of [{type:'move',cell:10},{type:'icon',icon:'sun'},
      {type:'disposition',disposition:'friendly'},{type:'heal_npc',amount:1}]) {
      await expect(send(users.dm,{ ...command,targetId })).rejects.toMatchObject({status:409});
    }
    await send(users.dm,{type:'start'});
    await db.query('update public.players set current_hp=0 where id=$1',[characterId]);
    await expect(send(users.player,{type:'next'})).rejects.toMatchObject({status:409});
    await expect(db.query('update public.players set current_hp=1 where id=$1',[characterId])).rejects.toMatchObject({code:'PT409'});
    for (const roll of [10,9,15,1,2]) {
      const previous = await view();
      await save(roll);
      expect((await view()).round).toBe(previous.round+1);
      await expect(db.query('select public.player_death_save($1,$2,$3,20)',
        [users.player,characterId,previous.token])).rejects.toMatchObject({code:'PT409'});
      expect((await view()).turn).toBe(characterId);
    }
    const recoveryRound = (await view()).round;
    expect((await save(10)).rows[0].p).toMatchObject({current_hp:1,death_saves:[]});
    expect(await view()).toMatchObject({round:recoveryRound+1,actionUsed:false});
    await db.query('update public.players set current_hp=0 where id=$1',[characterId]);
    await send(users.dm, {type:'spawn',name:'Wolf',hp:7});
    for (let i=1; i<=6; i++) {
      expect((await save(9)).rows[0].p.death_saves).toHaveLength(i);
      expect((await view()).npcTurn).toBe((await view()).enemies.find(e=>e.name==='Wolf').id);
      await send(users.dm,{type:'next'});
    }
    await expect(save(20)).rejects.toMatchObject({code:'PT409'});
    await send(users.dm,{type:'finish'});
    expect((await db.query('select current_hp,death_saves from public.players where id=$1',[characterId])).rows[0])
      .toEqual({current_hp:0,death_saves:[]});
  } finally {
    await sessions.endSession(sessionId,users.dm);
  }
});

it('charges one failure per active NPC hit at zero HP, observing reach, turn and the six-attempt cap', async () => {
  await db.exec('set role service_role');
  await db.query("update public.players set current_hp=1 where id=$1",[characterId]);
  const { sessionId, joinCode } = await sessions.createSession(users.dm);
  await sessions.joinSession(users.player, joinCode, characterId);
  const view = async () => (await sessions.getSnapshot(sessionId, users.dm)).encounter;
  const send = async (user, command) => sessions.encounter(sessionId, user, {token:(await view()).token, ...command});
  const save = async () => db.query('select public.player_death_save($1,$2,$3,9)',[users.player,characterId,(await view()).token]);
  try {
    await send(users.dm, {type:'spawn', name:'Wolf', hp:8});
    const actorId = (await view()).enemies[0].id;
    const hit = { type:'damage', attack:'bow', amount:8, targetKind:'players', targetId:characterId, actorId };
    await send(users.player, {type:'move', targetId:characterId, cell:0});
    await send(users.dm, {type:'move', targetId:actorId, cell:3});
    await send(users.dm, {type:'start'});
    await send(users.player, {type:'next'});
    await send(users.dm, hit);
    expect((await view()).players[0]).toMatchObject({hp:0,saveAttempts:0});
    await send(users.dm, {type:'next'});
    for (const attempts of [2,4,6]) {
      await expect(send(users.dm,hit)).rejects.toMatchObject({status:409});
      await save();
      expect((await view()).npcTurn).toBe(actorId);
      await expect(send(users.dm,{...hit, attack:'blade'})).rejects.toMatchObject({status:409});
      await send(users.dm,hit);
      await expect(send(users.dm,hit)).rejects.toMatchObject({status:409});
      expect((await view()).players[0]).toMatchObject({hp:0,saveAttempts:attempts});
      await send(users.dm, {type:'next'});
    }
    expect((await view()).npcTurn).toBe(actorId);
    await expect(send(users.dm,hit)).rejects.toMatchObject({status:409});
    expect((await view()).actionUsed).toBe(false);
    const state = await db.query('select death_saves from public.players where id=$1',[characterId]);
    expect(state.rows[0].death_saves).toEqual([9,0,9,0,9,0]);
    await send(users.dm,{type:'finish'});
  } finally {
    await sessions.endSession(sessionId,users.dm);
  }
});

it('generates a shared map, collects once and traverses without refreshing the turn', async () => {
  await db.query('update public.players set current_hp=10 where id=$1',[characterId]);
  const {sessionId,joinCode} = await sessions.createSession(users.dm);
  const view = async (id=users.dm) => (await sessions.getSnapshot(sessionId,id)).encounter;
  const send = async (user, command) => sessions.encounter(sessionId,user,{token:(await view()).token,...command});
  try {
    await sessions.joinSession(users.player,joinCode,characterId);
    await send(users.dm,{type:'spawn',name:'Guard',hp:10});
    const {terrain,players,enemies,token} = await view();
    expect((await view(users.player)).terrain).toEqual(terrain);
    expect(terrain.blocked).toHaveLength(30);
    expect(terrain.items).toHaveLength(5);
    expect(new Set([...terrain.blocked,...terrain.items.map(i=>i.cell),players[0].cell,enemies[0].cell]).size).toBe(37);
    await expect(send(users.player,{type:'traverse'})).rejects.toMatchObject({status:403});
    const item = terrain.items[0];
    const pickup = {type:'pickup',cell:item.cell};
    await expect(send(users.player,pickup)).rejects.toMatchObject({status:409});
    await expect(send(users.dm,pickup)).rejects.toMatchObject({status:403});
    await send(users.player,{type:'move',targetId:characterId,cell:item.cell});
    const attempts = await Promise.allSettled([send(users.player,pickup),send(users.player,pickup)]);
    expect(attempts.filter(a=>a.status==='fulfilled')).toHaveLength(1);
    expect((await view()).terrain.items).toHaveLength(4);
    await send(users.dm,{type:'start'});
    await send(users.player,{type:'action'});
    const before = await view();
    await send(users.dm,{type:'traverse'});
    const after = await view(users.player);
    expect(after).toMatchObject({actionUsed:true,round:1,turn:characterId,terrain:{area:2}});
    expect(after.terrain.biome).not.toBe(terrain.biome);
    expect(after.terrain.blocked).not.toEqual(terrain.blocked);
    expect(after.players[0].cell).toBe(item.cell);
    expect(after.enemies[0].cell).toBe(enemies[0].cell);
    expect(after.terrain.blocked).not.toContain(item.cell);
    expect(after.terrain.blocked).not.toContain(enemies[0].cell);
    expect(after.token).not.toBe(before.token);
    await expect(send(users.dm,{type:'traverse',token:before.token})).rejects.toMatchObject({status:409});
    await expect(send(users.player,{...pickup,token})).rejects.toMatchObject({status:409});
    expect((await db.query('select name,item_type,quantity from public.items where player_id=$1',[characterId])).rows)
      .toEqual([{name:item.name,item_type:item.type,quantity:1}]);
  } finally {
    await sessions.endSession(sessionId,users.dm);
  }
});

it('blocks disconnected destinations and over-budget detours for players and enemies', async () => {
  const {sessionId,joinCode} = await sessions.createSession(users.dm);
  const view = async () => (await sessions.getSnapshot(sessionId,users.dm)).encounter;
  const send = async (user,command) => sessions.encounter(sessionId,user,{token:(await view()).token,...command});
  const walls = async blocked => db.query('update game_sessions.sessions set terrain=$1 where id=$2',
    [{area:1,biome:'Ruins',blocked,items:[]},sessionId]);
  try {
    await walls([]);
    await sessions.joinSession(users.player,joinCode,characterId);
    await send(users.dm,{type:'spawn',name:'Guard',hp:10});
    const npc = (await view()).enemies[0].id;
    const move = (cell,enemy=false) => send(enemy ? users.dm : users.player,{type:'move',targetId:enemy?npc:characterId,cell});
    await move(0);
    await move(2,true);
    await walls([1,16]);
    await expect(move(17)).rejects.toMatchObject({status:409});
    await expect(move(1)).rejects.toMatchObject({status:409});
    await walls([1,17,33]);
    await send(users.dm,{type:'start'});
    await expect(move(3)).rejects.toMatchObject({status:409});
    expect((await view()).moveUsed).toBe(false);
    await move(16);
    await send(users.player,{type:'next'});
    await expect(move(0,true)).rejects.toMatchObject({status:409});
    await expect(move(1,true)).rejects.toMatchObject({status:409});
    expect((await view()).moveUsed).toBe(false);
    await move(18,true);
    await send(users.dm,{type:'traverse'});
    expect((await view()).moveUsed).toBe(true);
  } finally { await sessions.endSession(sessionId,users.dm); }
});
