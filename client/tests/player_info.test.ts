import { entityResponse } from '../src/validation/character';
import { describe, expect, it } from 'vitest';
import { classOptions, createEmptyNpc, createEmptyPlayer, npcTypeOptions, type InventoryItem, type Skill } from '../src/components/player_info';
import { normalizeNpc, normalizePlayer, playerReducer } from '../src/reducers/infoReducer';

const inventoryItem = (clientId: string, name: string): InventoryItem => ({
  id: '',
  clientId,
  name,
  item_type: 'Tool',
  description: 'Useful adventuring gear.',
  quantity: 1,
  str_modifier: 1,
  dex_modifier: 0,
  con_modifier: 0,
  int_modifier: 0,
  wis_modifier: 0,
  cha_modifier: 0,
  effectiveness: 5,
});

describe('player and NPC models', () => {
  it('creates players without a type field', () => {
    const player = createEmptyPlayer();
    expect(player).toMatchObject({ id: '0', str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0, current_hp: 0, max_hp: 0, level: 0 });
    expect(player).not.toHaveProperty('type');
    expect(normalizePlayer({ ...player, type: 'Non-Player Enemy' } as never)).not.toHaveProperty('type');
  });

  it('creates NPCs with only a reserved NPC type', () => {
    expect(createEmptyNpc().type).toBe('Non-Player Neutral');
    expect(npcTypeOptions).toEqual(['Non-Player Enemy', 'Non-Player Neutral', 'Non-Player Ally']);
    expect(normalizeNpc({ type: 'Player' as never }).type).toBe('Non-Player Neutral');
  });

  it('normalizes editable locations with stable client ids', () => {
    const player = entityResponse({ player: { ...createEmptyPlayer(), id: crypto.randomUUID(), sheet_revision: crypto.randomUUID(), locations: [
      { id: '1', name: 'Waterdeep', relation: 'Home', background: 'A harbor city.' },
      { id: '2', clientId: 'existing-client-id', name: 'Candlekeep', relation: 'Study', background: 'A library.' },
    ] } }, 'players');
    expect(player.locations[0].clientId).toMatch(/\S/);
    expect(player.locations[1].clientId).toBe('location:2');
  });

  it('exposes all supported class options', () => {
    expect(classOptions).toHaveLength(12);
  });

  it('keeps class, race, and title entries beyond the three-row viewport', () => {
    const values = ['One', 'Two', 'Three', 'Four'];
    const player = (['classes', 'races', 'titles'] as const).reduce((state, field) => (
      values.reduce((next, value) => playerReducer(next, { type: 'ADD_LIST_ITEM', field, value }), state)
    ), createEmptyPlayer());

    expect(player.classes).toEqual(values);
    expect(player.races).toEqual(values);
    expect(player.titles).toEqual(values);
  });

  it('migrates legacy local draft HP into current and max HP', () => {
    expect(normalizePlayer({ hp: 23 } as never)).toMatchObject({ current_hp: 23, max_hp: 23 });
  });

  it('adds multiple inventory items and removes only the selected item', () => {
    const first = inventoryItem('item-one', 'Rope');
    const second = inventoryItem('item-two', 'Lantern');
    const withFirst = playerReducer(createEmptyPlayer(), { type: 'ADD_ITEM', item: first });
    const withBoth = playerReducer(withFirst, { type: 'ADD_ITEM', item: second });
    const afterRemoval = playerReducer(withBoth, { type: 'REMOVE_ITEM', clientId: first.clientId });

    expect(withBoth.inventory.map((item) => item.name)).toEqual(['Rope', 'Lantern']);
    expect(afterRemoval.inventory).toHaveLength(1);
    expect(afterRemoval.inventory[0]).toMatchObject({ clientId: second.clientId, name: 'Lantern' });
  });

  it('updates an inventory item in place without duplicating it', () => {
    const original = inventoryItem('item-one', 'Rope');
    const withItem = playerReducer(createEmptyPlayer(), { type: 'ADD_ITEM', item: original });
    const updated = playerReducer(withItem, {
      type: 'UPDATE_ITEM',
      item: { ...original, name: 'Silk Rope', effectiveness: 8 },
    });

    expect(updated.inventory).toHaveLength(1);
    expect(updated.inventory[0]).toMatchObject({ clientId: original.clientId, name: 'Silk Rope', effectiveness: 8 });
  });

  it('adds multiple skills and removes only the selected skill', () => {
    const first: Skill = { id: '', clientId: 'skill-one', name: 'Arcana', description: 'Recall magical lore.', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 };
    const second: Skill = { id: '', clientId: 'skill-two', name: 'Stealth', description: 'Move without notice.', str_modifier: 0, dex_modifier: 1, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 };
    const withFirst = playerReducer(createEmptyPlayer(), { type: 'ADD_SKILL', skill: first });
    const withBoth = playerReducer(withFirst, { type: 'ADD_SKILL', skill: second });
    const afterRemoval = playerReducer(withBoth, { type: 'REMOVE_SKILL', clientId: first.clientId });

    expect(withBoth.skills.map((skill) => skill.name)).toEqual(['Arcana', 'Stealth']);
    expect(afterRemoval.skills).toEqual([second]);
  });
});
