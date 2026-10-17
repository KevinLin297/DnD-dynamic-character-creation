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
  classes: [], titles: [], races: [], statuses: [], spell_slots: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 }, equipped_items: { main_hand: null, off_hand: null, chestplate: null, head: null, gauntlets: null, leggings: null, feet: null, accessory: null }, locations: [], inventory: [], skills: [],
};

describe('central request contracts', () => {
  it('declares a contract for every route category', () => {
    expect(Object.keys(contracts)).toEqual(expect.arrayContaining(['none', 'infoId', 'itemCopy', 'locationCopy', 'playAction', 'playerCreate', 'playerUpdate', 'npcCreate', 'npcUpdate', 'playerBackground', 'npcBackground', 'stats', 'image']));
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

  it('validates item IDs and unambiguous location copy references', async () => {
    expect((await run(validate(contracts.itemCopy), { params: { itemId: '42' }, body: {} })).status).toBe(200);
    expect((await run(validate(contracts.locationCopy), { params: { ownerKind: 'players', locationId: '17' }, body: {} })).status).toBe(200);
    expect((await run(validate(contracts.itemCopy), { params: { itemId: 'item-42' }, body: {} })).status).toBe(400);
    expect((await run(validate(contracts.locationCopy), { params: { ownerKind: 'characters', locationId: '17' }, body: {} })).status).toBe(400);
  });

  it('rejects current HP above max HP and item owner spoofing', async () => {
    const hp = await run(validate(contracts.playerCreate), { params: {}, body: { ...player, current_hp: 11, max_hp: 10 } });
    expect(hp.status).toBe(400);
    const spoofed = await run(validate(contracts.playerCreate), { params: {}, body: { ...player, inventory: [{ id: '1', player_id: 'other', name: 'Sword', item_type: 'Weapon', description: 'A steel blade.', quantity: 1, str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 50 }] } });
    expect(spoofed.status).toBe(400);
  });

  it('accepts bounded skills and rejects client IDs, owner spoofing, and invalid effects', async () => {
    const valid = await run(validate(contracts.playerCreate), { params: {}, body: { ...player, skills: [{ id: '42', name: 'Arcana', description: 'Recognize magical lore.', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 }] } });
    expect(valid.status).toBe(200);
    for (const skill of [
      { clientId: 'ui-only', name: 'Arcana', description: 'Lore' },
      { player_id: 'other', name: 'Arcana', description: 'Lore' },
      { name: '', description: 'Lore' },
      { name: 'Arcana', description: '' },
    ]) {
      const result = await run(validate(contracts.npcCreate), { params: {}, body: { ...player, type: 'Non-Player Ally', skills: [skill] } });
      expect(result.status).toBe(400);
    }
  });

  it('accepts bounded item descriptions for save and generation endpoints', async () => {
    const inventory = [{ name: 'Sword', item_type: 'Weapon', description: 'A balanced steel blade.', quantity: 1, str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 75 }];
    expect((await run(validate(contracts.playerCreate), { params: {}, body: { ...player, inventory } })).status).toBe(200);
    expect((await run(validate(contracts.playerBackground), { params: {}, body: { inventory } })).status).toBe(200);
    expect((await run(validate(contracts.playerCreate), { params: {}, body: { ...player, inventory: [{ ...inventory[0], description: 'x'.repeat(501) }] } })).status).toBe(400);
    expect((await run(validate(contracts.playerCreate), { params: {}, body: { ...player, inventory: [{ ...inventory[0], item_type: 'Anything' }] } })).status).toBe(400);
    expect((await run(validate(contracts.playerCreate), { params: {}, body: { ...player, inventory: [{ ...inventory[0], quantity: 0 }] } })).status).toBe(400);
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

  it('accepts strict bounded play actions and rejects spoofed fields', async () => {
    const valid = await run(validate(contracts.playAction), { params: { infoId: ' player-1 ' }, body: { type: 'deal_damage', targetKind: 'npcs', targetId: ' npc-1 ', amount: 12 } });
    expect(valid.status).toBe(200);
    expect(valid.request.validated.body).toEqual({ type: 'deal_damage', targetKind: 'npcs', targetId: 'npc-1', amount: 12 });
    expect((await run(validate(contracts.playAction), { params: { infoId: 'player-1' }, body: { type: 'equip_item', slot: 'main_hand', itemId: '42' } })).status).toBe(200);
    for (const body of [
      { type: 'damage', amount: 0 },
      { type: 'heal', amount: 501 },
      { type: 'add_status', status: ' ' },
      { type: 'use_spell_slot', level: '10' },
      { type: 'damage', amount: 2, user_id: 'other-user' },
      { type: 'unknown' },
    ]) {
      expect((await run(validate(contracts.playAction), { params: { infoId: 'player-1' }, body })).status).toBe(400);
    }
  });

  it('rejects spoofed MIME types and malformed allowed-format image bytes', async () => {
    const spoofed = await run(validateImage, { file: { buffer: Buffer.from('GIF89a\x01\x00\x01\x00;'), size: 11, mimetype: 'image/png' } });
    const malformed = await run(validateImage, { file: { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]), size: 4, mimetype: 'image/png' } });
    expect(spoofed.status).toBe(400);
    expect(malformed.status).toBe(400);
  });
});
