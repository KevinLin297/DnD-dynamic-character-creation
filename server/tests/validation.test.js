import { describe, expect, it } from 'vitest';
import { validate, validateImage } from '../validation/middleware.js';
import { contracts } from '../validation/schemas.js';

function run(middleware, request) {
  return new Promise((resolve) => {
    const response = { status(code) { this.statusCode = code; return this; }, json(data) { resolve({ status: this.statusCode, data, request }); } };
    middleware(request, response, () => resolve({ status: 200, request }));
  });
}

const player = {
  name: '', gender: '', physical_description: '', background: '', image_url: '', image_path: '',
  str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0, current_hp: 0, max_hp: 0, level: 0, alignment: '',
  classes: [], titles: [], races: [], statuses: [], spell_slots: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 }, locations: [], inventory: [],
};

describe('central request contracts', () => {
  it('declares a contract for every route category', () => {
    expect(Object.keys(contracts)).toEqual(expect.arrayContaining(['none', 'infoId', 'playerCreate', 'playerUpdate', 'npcCreate', 'npcUpdate', 'playerBackground', 'npcBackground', 'stats', 'image']));
    expect(contracts).not.toHaveProperty('playerAppearance');
  });

  it('rejects server-owned and unknown fields before a save controller runs', async () => {
    const result = await run(validate(contracts.playerCreate), { params: {}, body: { ...player, id: 'server-id', user_id: 'other-user' } });
    expect(result.status).toBe(400);
    expect(result.data.details.map((detail) => detail.field)).toContain('id');
  });

  it('sanitizes valid entity IDs and bodies onto req.validated', async () => {
    const request = { params: { infoId: ' player-1 ' }, body: { ...player, current_hp: 80, max_hp: 120 } };
    const result = await run(validate(contracts.playerUpdate), request);
    expect(result.status).toBe(200);
    expect(request.validated).toEqual({ params: { infoId: 'player-1' }, body: { ...player, current_hp: 80, max_hp: 120 } });
  });

  it('rejects current HP above max HP and item owner spoofing', async () => {
    const hp = await run(validate(contracts.playerCreate), { params: {}, body: { ...player, current_hp: 11, max_hp: 10 } });
    expect(hp.status).toBe(400);
    const spoofed = await run(validate(contracts.playerCreate), { params: {}, body: { ...player, inventory: [{ id: '1', player_id: 'other', name: 'Sword', item_type: 'Weapon', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 50 }] } });
    expect(spoofed.status).toBe(400);
  });

  it('rejects invalid NPC types, score values, and location client IDs', async () => {
    const npc = { ...player, type: 'Monster', str: 21, locations: [{ name: 'Inn', relation: 'Home', background: 'Safe', clientId: 'ui-only' }] };
    const result = await run(validate(contracts.npcCreate), { params: {}, body: npc });
    expect(result.status).toBe(400);
    expect(result.data.details.length).toBeGreaterThan(2);
  });

  it('validates stats payloads and upload MIME types before side effects', async () => {
    const badStats = await run(validate(contracts.stats), { params: {}, body: { stats: { str: 0 }, ASbonuses: 9, classes: [] } });
    expect(badStats.status).toBe(400);
    const badImage = await run(validateImage, { file: { buffer: Buffer.from('file'), size: 4, mimetype: 'image/svg+xml' } });
    expect(badImage.status).toBe(400);
  });

  it('rejects spoofed MIME types and malformed allowed-format image bytes', async () => {
    const spoofed = await run(validateImage, { file: { buffer: Buffer.from('GIF89a\x01\x00\x01\x00;'), size: 11, mimetype: 'image/png' } });
    const malformed = await run(validateImage, { file: { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]), size: 4, mimetype: 'image/png' } });
    expect(spoofed.status).toBe(400);
    expect(malformed.status).toBe(400);
  });
});
