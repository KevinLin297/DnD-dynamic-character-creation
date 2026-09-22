import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock, generateContent } = vi.hoisted(() => ({
  supabaseMock: { from: vi.fn(), storage: { from: vi.fn() } },
  generateContent: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => supabaseMock) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {
  this.models = { generateContent };
}) }));

import { generate_appearance, generate_background, generate_stats, get_character_list, upload_character } from '../controllers.js';
import router from '../routes.js';

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

function database() {
  const rows = {
    characters: [
      { id: '1', user_id: 'user-1', name: 'Hero', type: 'Player' },
      { id: '2', user_id: 'user-1', name: 'Scout', type: 'Non-Player Ally' },
      { id: '3', user_id: 'user-2', name: 'Hidden', type: 'Player' },
    ],
    locations: [],
  };
  let nextChar = 4;
  let nextLocation = 1;
  supabaseMock.from.mockImplementation(table => {
    const query = { table, op: 'select', filters: [], value: null, singleRow: false };
    query.select = vi.fn(() => query);
    query.insert = vi.fn(value => { query.op = 'insert'; query.value = value; return query; });
    query.update = vi.fn(value => { query.op = 'update'; query.value = value; return query; });
    query.delete = vi.fn(() => { query.op = 'delete'; return query; });
    query.eq = vi.fn((field, value) => { query.filters.push([field, value]); return query; });
    query.not = vi.fn((field, _operator, value) => {
      query.excluded = [field, value.slice(1, -1).split(',')];
      return query;
    });
    const run = () => {
      let matching = rows[table].filter(row =>
        query.filters.every(([field, value]) => String(row[field]) === String(value)) &&
        (!query.excluded || !query.excluded[1].includes(String(row[query.excluded[0]]))));
      if (query.op === 'insert') {
        const values = Array.isArray(query.value) ? query.value : [query.value];
        matching = values.map(value => ({ ...value, id: table === 'characters' ? String(nextChar++) : String(nextLocation++) }));
        rows[table].push(...matching);
      } else if (query.op === 'update') {
        matching.forEach(row => Object.assign(row, query.value));
      } else if (query.op === 'delete') {
        rows[table] = rows[table].filter(row => !matching.includes(row));
      }
      return { data: query.singleRow ? matching[0] ?? null : matching, error: null };
    };
    query.single = vi.fn(() => { query.singleRow = true; return Promise.resolve(run()); });
    query.maybeSingle = vi.fn(() => { query.singleRow = true; return Promise.resolve(run()); });
    query.then = (resolve, reject) => Promise.resolve(run()).then(resolve, reject);
    return query;
  });
  return rows;
}

describe('typed character routes and persistence', () => {
  beforeEach(() => { supabaseMock.from.mockReset(); generateContent.mockReset(); });

  it('registers authenticated typed routes ahead of the ID routes', () => {
    const paths = router.stack.filter(layer => layer.route).map(layer => layer.route.path);
    expect(paths.indexOf('/characters/players')).toBeLessThan(paths.indexOf('/characters/:charId'));
    expect(paths.indexOf('/characters/npcs')).toBeLessThan(paths.indexOf('/characters/:charId'));
    expect(router.stack.findIndex(layer => layer.name === 'authMiddleware')).toBeLessThan(
      router.stack.findIndex(layer => layer.route?.path === '/characters/players'));
  });

  it('lists only the authenticated owner and requested character kind', async () => {
    database();
    const playerRes = response();
    await get_character_list({ user: { id: 'user-1' }, characterKind: 'player' }, playerRes);
    expect(playerRes.json).toHaveBeenCalledWith({ characters: [{ id: '1', user_id: 'user-1', name: 'Hero', type: 'Player' }] });
    const npcRes = response();
    await get_character_list({ user: { id: 'user-1' }, characterKind: 'npc' }, npcRes);
    expect(npcRes.json).toHaveBeenCalledWith({ characters: [{ id: '2', user_id: 'user-1', name: 'Scout', type: 'Non-Player Ally' }] });
  });

  it('creates and updates an owned NPC with locations and ignores client owner fields', async () => {
    const rows = database();
    const created = response();
    await upload_character({ user: { id: 'user-1' }, characterKind: 'npc', params: {}, body: {
      id: '0', user_id: 'user-2', clientId: 'draft', type: 'Non-Player Neutral', name: 'Keeper',
      locations: [{ id: '0', clientId: 'local', name: 'Tower', relation: 'home', background: 'Old' }],
    } }, created);
    expect(created.status).toHaveBeenCalledWith(201);
    const saved = created.json.mock.calls[0][0].character;
    expect(saved).toMatchObject({ id: '4', user_id: 'user-1', type: 'Non-Player Neutral' });
    expect(saved).not.toHaveProperty('clientId');
    expect(saved.locations).toMatchObject([{ id: '1', name: 'Tower' }]);
    expect(rows.locations[0]).not.toHaveProperty('clientId');

    const updated = response();
    await upload_character({ user: { id: 'user-1' }, characterKind: 'npc', params: { charId: saved.id }, body: {
      id: 'different', type: 'Non-Player Neutral', name: 'Keeper Updated',
      locations: [{ id: '1', name: 'New Tower', relation: 'home', background: 'New' }],
    } }, updated);
    expect(updated.json.mock.calls[0][0].character).toMatchObject({ id: '4', name: 'Keeper Updated', locations: [{ id: '1', name: 'New Tower' }] });
  });

  it('creates a player without a type and returns a persisted ID', async () => {
    database();
    const res = response();
    await upload_character({ user: { id: 'user-1' }, characterKind: 'player', params: {}, body: { id: '0', name: 'New Hero' } }, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].character).toMatchObject({ id: '4', type: 'Player', user_id: 'user-1', locations: [] });
  });

  it('rejects cross-kind updates and other users’ characters', async () => {
    database();
    const wrongKind = response();
    await upload_character({ user: { id: 'user-1' }, characterKind: 'player', params: { charId: '2' }, body: { name: 'Changed' } }, wrongKind);
    expect(wrongKind.status).toHaveBeenCalledWith(404);
    const otherUser = response();
    await upload_character({ user: { id: 'user-1' }, params: { charId: '3' }, body: { name: 'Changed' } }, otherUser);
    expect(otherUser.status).toHaveBeenCalledWith(404);
    const changedType = response();
    await upload_character({ user: { id: 'user-1' }, params: { charId: '1' }, body: { type: 'Non-Player Ally' } }, changedType);
    expect(changedType.status).toHaveBeenCalledWith(400);
  });
});

describe('generation contracts', () => {
  beforeEach(() => { supabaseMock.from.mockReset(); generateContent.mockReset(); });

  it('returns snake_case background fields while preserving supplied values', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({
      name: 'Generated', type: 'Player', physical_description: 'Generated look', background: 'Story',
      locations: [], races: ['Elf'], alignment: 'neutral good', titles: [], classes: ['Wizard'], gender: 'female',
    }) });
    const res = response();
    await generate_background({ user: { id: 'user-1' }, body: { name: 'Chosen', physical_description: 'Blue cloak' } }, res);
    expect(res.json.mock.calls[0][0]).toMatchObject({ name: 'Chosen', physical_description: 'Blue cloak' });
    const prompt = generateContent.mock.calls[0][0].contents[0].text;
    expect(prompt).toContain('Blue cloak');
  });

  it('defaults a type-absent player generation request to Player', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({
      name: 'Generated', type: 'Non-Player Enemy', physical_description: 'Blue cloak', background: 'Story',
      locations: [], races: ['Elf'], alignment: 'neutral good', titles: [], classes: ['Wizard'], gender: 'female',
    }) });
    const res = response();
    await generate_background({ user: { id: 'user-1' }, body: { name: 'Hero' } }, res);
    expect(generateContent.mock.calls[0][0].contents[0].text).toContain('"type": "Player"');
    expect(res.json.mock.calls[0][0]).toMatchObject({ type: 'Player', name: 'Hero' });
  });

  it('rejects invalid explicit character types before calling Gemini', async () => {
    const res = response();
    await generate_background({ user: { id: 'user-1' }, body: { type: 'Dragon' } }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('rejects malformed generated stats', async () => {
    generateContent.mockResolvedValue({ text: '{"str": 12}' });
    const res = response();
    await generate_stats({ user: { id: 'user-1' }, body: { stats: { str: 10 }, ASbonuses: 1, classes: ['Fighter'] } }, res);
    expect(res.status).toHaveBeenCalledWith(502);
  });

  it('rejects malformed generated background data', async () => {
    generateContent.mockResolvedValue({ text: '{"name":"Missing fields"}' });
    const res = response();
    await generate_background({ user: { id: 'user-1' }, body: {} }, res);
    expect(res.status).toHaveBeenCalledWith(502);
  });

  it('returns an image URL and storage path and handles missing image data', async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.storage.from.mockReturnValue({ upload, getPublicUrl: () => ({ data: { publicUrl: 'https://example.test/image.png' } }) });
    generateContent.mockResolvedValueOnce({ candidates: [{ content: { parts: [{ inlineData: { data: 'aGVsbG8=', mimeType: 'image/png' } }] } }] });
    const res = response();
    await generate_appearance({ user: { id: 'user-1' }, body: { physical_description: 'Blue cloak' } }, res);
    expect(res.json.mock.calls[0][0]).toMatchObject({ image_url: 'https://example.test/image.png', image_path: expect.stringMatching(/^user-1\//) });
    expect(generateContent.mock.calls[0][0]).toMatchObject({ model: 'gemini-2.5-flash-image', config: { responseModalities: ['IMAGE'] } });
    expect(generateContent.mock.calls[0][0].contents[0].text).toContain('Blue cloak');
    generateContent.mockResolvedValueOnce({ candidates: [] });
    const missing = response();
    await generate_appearance({ user: { id: 'user-1' }, body: {} }, missing);
    expect(missing.status).toHaveBeenCalledWith(502);
  });
});
