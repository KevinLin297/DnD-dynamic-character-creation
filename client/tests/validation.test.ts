import { describe, expect, it } from 'vitest';
import { createEmptyNpc, createEmptyPlayer, type PlayerInfo } from '../src/components/player_info';
import {
  imageFileError,
  entityListResponse,
  generationPayload,
  backgroundResponse,
  copyInfoDraft,
  locationError,
  locationsResponse,
  normalizePlayerDraft,
  npcSavePayload,
  parseEffectivenessInput,
  playActionResponse,
  playerSavePayload,
  saveResponse,
  statsGenerationPayload,
  statsResponse,
} from '../src/validation/character';

describe('client character validation', () => {
  it('allocates generation bonuses at the same levels as character validation', () => {
    const points = [3, 4, 8, 12, 16, 19, 20].map(level =>
      statsGenerationPayload({ ...createEmptyPlayer(), level }).ASbonuses);
    expect(points).toEqual([0, 1, 2, 3, 4, 5, 5]);
  });

  it('accepts only effectiveness integers in the persisted range', () => {
    expect(['0', '7', '100'].map(parseEffectivenessInput)).toEqual([0, 7, 100]);
    for (const value of ['', '1.5', '-1', '+1', '1e2', ' 7', '7 ', '101', 'abc']) {
      expect(parseEffectivenessInput(value)).toBeNull();
    }
  });

  it('keeps old partial drafts usable while bounding numeric values', () => {
    const player = normalizePlayerDraft({ name: 42 as never, str: 99, locations: [{ name: 'Home' } as never], equipped_items: { armor: '7' } as never, inventory: [{ item_type: 'Armor' } as never] });
    expect(player).toMatchObject({ id: '0', name: '', str: 20 });
    expect(player.locations[0]).toMatchObject({ name: 'Home', relation: '', background: '', clientId: expect.any(String) });
    expect(player.equipped_items.chestplate).toBe('7');
    expect(player.inventory[0].item_type).toBe('Chestplate');
  });

  it('copies a character into a new draft without persisted or equipped IDs', () => {
    const source = {
      ...createEmptyPlayer(),
      id: 'player-1',
      name: 'Source',
      locations: [{ id: '17', clientId: 'location-ui', name: 'Keep', relation: 'Home', background: 'Stone' }],
      inventory: [{ id: '42', clientId: 'item-ui', name: 'Sword', item_type: 'Weapon' as const, description: 'Steel', quantity: 1, str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 10 }],
      skills: [{ id: '9', clientId: 'skill-ui', name: 'Alert', description: 'Always ready.', str_modifier: 0, dex_modifier: 1, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 }],
      equipped_items: { ...createEmptyPlayer().equipped_items, main_hand: '42' },
    };

    const copy = copyInfoDraft(source, 'players');

    expect(copy).toMatchObject({ id: '0', name: 'Source' });
    expect(copy.locations[0].id).toBe('');
    expect(copy.inventory[0].id).toBe('');
    expect(copy.skills[0].id).toBe('');
    expect(Object.values(copy.equipped_items).every((itemId) => itemId === null)).toBe(true);
    expect(copy.locations[0].clientId).not.toBe(source.locations[0].clientId);
    expect(copy.inventory[0].clientId).not.toBe(source.inventory[0].clientId);
  });

  it('strips UI and server-owned IDs from create/update save payloads', () => {
    const player: PlayerInfo = {
      ...createEmptyPlayer(), id: 'player-1', classes: ['Wizard'], level: 10, current_hp: 80, max_hp: 120,
      statuses: [{ clientId: 'status-ui', name: 'Poisoned', str_modifier: -1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 }], spell_slots: { '1': 4, '2': 3, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 },
      locations: [{ id: 'location-1', clientId: 'ui-id', name: 'Home', relation: 'Home', background: 'Village' }],
      inventory: [{ id: 'item-1', clientId: 'item-ui', name: 'Sword', item_type: 'Weapon', description: 'A balanced steel blade.', quantity: 2, str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 75 }],
      skills: [{ id: 'skill-1', clientId: 'skill-ui', name: 'Arcana', description: 'Recall magical lore.', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 }],
    };
    const payload = playerSavePayload(player);
    expect(payload).not.toHaveProperty('id');
    expect(payload.locations[0]).toEqual({ id: 'location-1', name: 'Home', relation: 'Home', background: 'Village' });
    expect(payload.max_hp).toBe(120);
    expect(payload.statuses).toEqual([{ name: 'Poisoned', str_modifier: -1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 }]);
    expect(payload.spell_slots['2']).toBe(3);
    expect(payload.inventory[0]).toEqual({ id: 'item-1', name: 'Sword', item_type: 'Weapon', description: 'A balanced steel blade.', quantity: 2, str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 75 });
    expect(payload.skills[0]).toEqual({ id: 'skill-1', name: 'Arcana', description: 'Recall magical lore.', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 });
    const generated = generationPayload({ ...player, passives: [{ name: 'Alert', description: 'Cannot be surprised.' }] } as never, 'players');
    expect(generated).toEqual(expect.objectContaining({ inventory: payload.inventory }));
    expect(generated).toEqual(expect.objectContaining({ statuses: payload.statuses, skills: payload.skills }));
    expect(generated).not.toEqual(expect.objectContaining({ current_hp: expect.anything(), spell_slots: expect.anything(), passives: expect.anything() }));
    expect(npcSavePayload({ ...createEmptyNpc(), id: 'npc-1' })).not.toHaveProperty('id');
  });

  it('normalizes missing skills and rejects malformed skill API responses', () => {
    expect(normalizePlayerDraft({ name: 'Legacy draft' }).skills).toEqual([]);
    expect(() => saveResponse({ player: { ...createEmptyPlayer(), skills: [{ id: '1', name: '', description: 'Effect' }] } }, 'players')).toThrow('invalid players save');
  });

  it('accepts authoritative play state and rejects malformed action responses', () => {
    const state = { kind: 'players', id: 'player-1', current_hp: 4, max_hp: 10, statuses: [{ name: 'Hidden', str_modifier: 0, dex_modifier: 1, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 }], spell_slots: { '1': 1, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 }, equipped_items: { main_hand: null, off_hand: null, chestplate: null, head: null, gauntlets: null, leggings: null, feet: null, accessory: null } };
    expect(playActionResponse({ actor: state }).actor).toMatchObject(state);
    expect(() => playActionResponse({ actor: { ...state, current_hp: 11 } })).toThrow('invalid play action actor');
    expect(() => playActionResponse({ actor: state, user_id: 'other-user' })).toThrow('invalid play action');
  });

  it('uses matching image and location constraints', () => {
    expect(imageFileError({ type: 'image/svg+xml', size: 1 } as File)).toContain('JPEG');
    expect(imageFileError({ type: 'image/png', size: 5 * 1024 * 1024 + 1 } as File)).toContain('5 MiB');
    expect(locationError({ name: '', relation: 'Home', background: 'Village' })).toBe('All location fields are required.');
  });

  it('normalizes valid entity, save, location, and generated API responses', () => {
    const player = { ...createEmptyPlayer(), id: crypto.randomUUID(), sheet_revision: crypto.randomUUID(), name: 'Mara', current_hp: 80, max_hp: 120, user_id: 'server-only' };
    expect(entityListResponse({ players: [player] }, 'players')[0]).toMatchObject({ id: player.id, name: 'Mara', max_hp: 120 });
    expect(saveResponse({ player }, 'players')).not.toHaveProperty('user_id');
    expect(locationsResponse({ locations: [{ id: 'loc-1', name: 'Home', relation: 'Home', background: 'Village' }] })[0].clientId).toEqual(expect.any(String));
    expect(backgroundResponse({ name: 'Generated', classes: ['Wizard'] }, 'players')).toMatchObject({ name: 'Generated' });
    expect(statsResponse({ str: 10, dex: 11, con: 12, int: 13, wis: 14, cha: 15 })).toMatchObject({ cha: 15 });
  });

  it('rejects malformed API response shapes instead of spreading them into UI state', () => {
    expect(() => entityListResponse({ players: {} }, 'players')).toThrow('invalid players list');
    expect(() => saveResponse({ player: 'not-an-object' }, 'players')).toThrow('invalid players save');
    expect(() => locationsResponse({ locations: [{ name: 3 }] })).toThrow('invalid locations');
    expect(() => statsResponse({ str: 20 })).toThrow('invalid stats');
  });
});
