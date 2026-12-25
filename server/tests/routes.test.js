import express from 'express';
import { once } from 'node:events';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { player } from './characterFixture.js';
import router from '../routes.js';

// Exercise the actual router, authentication, upload parsing and validation.
// A named response identifies which controller received the request.
const { handlers } = vi.hoisted(() => ({
  handlers: names => Object.fromEntries(names.map(name => [name, (req, res) => {
    res.json({ name, params: req.validated.params, user: req.user.id, extension: req.validated.file?.extension });
  }])),
}));
vi.mock('../controllers/characters.js', () => handlers([
  'list_players', 'list_npcs', 'get_player', 'get_npc', 'save_player', 'save_npc',
  'delete_player', 'delete_npc', 'get_player_locations', 'get_npc_locations',
  'play_player_action', 'play_npc_action', 'get_copy_item', 'get_copy_location',
]));
vi.mock('../controllers/generation.js', () => handlers([
  'generate_player_background', 'generate_npc_background', 'generate_player_stats', 'generate_npc_stats',
]));
vi.mock('../controllers/profile.js', () => handlers([
  'get_profile', 'set_username', 'get_profile_picture', 'put_profile_picture', 'submit_image', 'refresh_image',
]));
vi.mock('../supabaseAdmin.ts', () => ({
  supabase: { auth: { getUser: async token => ({ data: { user: token === 'valid' ? { id: 'owner' } : null } }) } },
}));

it('authenticates and validates username setup', async () => {
  const body = { username: 'Mage' };
  expect((await request('PUT', '/profile/username', body, null)).status).toBe(401);
  expect((await request('PUT', '/profile/username', { ...body, id: 'other' })).status).toBe(400);
  const response = await request('PUT', '/profile/username', body);
  expect(await response.json()).toMatchObject({ name: 'set_username', user: 'owner' });
});

let server;
let base;
beforeAll(async () => {
  server = express().use(express.json(), router).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
afterAll(() => new Promise(resolve => server.close(resolve)));

function request(method, path, data, token = 'valid') {
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  const form = data instanceof FormData;
  if (!form) headers['Content-Type'] = 'application/json';
  return fetch(base + path, { method, headers, body: form ? data : JSON.stringify(data) });
}

const stats = { stats: { str: 12, dex: 12, con: 12, int: 12, wis: 12, cha: 12 }, ASbonuses: 1, classes: [] };
describe.each(['player', 'npc'])('%s routes', kind => {
  const prefix = '/' + kind + 's';
  const sheet = kind === 'npc' ? { ...player, type: 'Non-Player Ally' } : player;
  const id = { infoId: '42' };

  it.each([
    ['GET', '', 'list_' + kind + 's', undefined, {}],
    ['POST', '', 'save_' + kind, sheet, {}],
    ['GET', '/42', 'get_' + kind, undefined, id],
    ['PUT', '/42', 'save_' + kind, sheet, id],
    ['DELETE', '/42', 'delete_' + kind, undefined, id],
    ['GET', '/42/locations', 'get_' + kind + '_locations', undefined, id],
    ['POST', '/42/actions', 'play_' + kind + '_action', { type: 'damage', amount: 2 }, id],
    ['POST', '/generation/background', 'generate_' + kind + '_background', {}, {}],
    ['POST', '/generation/stats', 'generate_' + kind + '_stats', stats, {}],
  ])('%s %s reaches %s only after authentication', async (method, path, name, body, params) => {
    expect((await request(method, prefix + path, body, null)).status).toBe(401);
    const response = await request(method, prefix + path, body);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name, params, user: 'owner' });
  });

  it('rejects invalid tokens, spoofed fields, the wrong sheet type and retired routes', async () => {
    expect((await request('GET', prefix, undefined, 'expired')).status).toBe(401);
    expect((await request('PUT', prefix + '/42', { ...sheet, user_id: 'other' })).status).toBe(400);
    const wrong = kind === 'npc' ? player : { ...player, type: 'Non-Player Ally' };
    expect((await request('POST', prefix, wrong)).status).toBe(400);
    expect((await request('POST', prefix + '/generation/appearance', {})).status).toBe(404);
  });

  it('accepts a multipart portrait and rejects a mismatched MIME type', async () => {
    const bytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
    const form = new FormData();
    form.append('image', new Blob([bytes], { type: 'image/gif' }), 'portrait.gif');
    const response = await request('POST', prefix + '/images', form);
    expect(await response.json()).toMatchObject({ name: 'submit_image', extension: 'gif' });
    form.set('image', new Blob([bytes], { type: 'image/png' }), 'portrait.png');
    expect((await request('POST', prefix + '/images', form)).status).toBe(400);
  });
});

it.each([
  ['/copy/items/12', 'get_copy_item', { itemId: '12' }],
  ['/copy/locations/npcs/15', 'get_copy_location', { ownerKind: 'npcs', locationId: '15' }],
])('routes %s with its validated identifiers', async (path, name, params) => {
  const response = await request('GET', path);
  expect(await response.json()).toEqual({ name, params, user: 'owner' });
});

it('limits repeated attempts to join sessions independently of profile reads', async () => {
  for (let i = 0; i < 10; i++) expect((await request('POST', '/sessions/join', {})).status).toBe(400);
  expect((await request('POST', '/sessions/join', {})).status).toBe(429);
  expect((await request('GET', '/profile')).status).toBe(200);
});
