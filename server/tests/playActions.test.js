import { describe, expect, it } from 'vitest';
import { applyPlayAction, itemFitsSlot, PlayActionError, publicPlayState } from '../services/playActions.js';

const row = () => ({
  id: 'player-1', classes: ['Wizard'], level: 3,
  current_hp: 8,
  max_hp: 10,
  statuses: [{ name: 'Blessed', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 1, cha_modifier: 0 }],
  spell_slots: { '1': 1, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 },
  equipped_items: { main_hand: null, off_hand: null, chestplate: null, head: null, gauntlets: null, leggings: null, feet: null, accessory: null },
});

describe('play action state transitions', () => {
  it('clamps damage and healing to valid HP bounds', () => {
    expect(applyPlayAction(row(), { type: 'damage', amount: 99 })).toEqual({ current_hp: 0 });
    expect(applyPlayAction(row(), { type: 'heal', amount: 99 })).toEqual({ current_hp: 10 });
  });

  it('deduplicates statuses case-insensitively and removes a selected status', () => {
    const blessed = { name: 'blessed', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 1, cha_modifier: 0 };
    const hidden = { name: 'Hidden', str_modifier: 0, dex_modifier: 1, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 };
    expect(applyPlayAction(row(), { type: 'add_status', status: blessed })).toEqual({ statuses: row().statuses });
    expect(applyPlayAction(row(), { type: 'add_status', status: hidden })).toEqual({ statuses: [...row().statuses, hidden] });
    expect(applyPlayAction(row(), { type: 'remove_status', status: 'BLESSED' })).toEqual({ statuses: [] });
  });

  it('spends and restores slots while rejecting exhausted or full levels', () => {
    expect(applyPlayAction(row(), { type: 'use_spell_slot', level: '1' }).spell_slots['1']).toBe(0);
    expect(applyPlayAction(row(), { type: 'restore_spell_slot', level: '2' }).spell_slots['2']).toBe(1);
    expect(() => applyPlayAction(row(), { type: 'use_spell_slot', level: '2' })).toThrow(PlayActionError);
    expect(() => applyPlayAction({ ...row(), spell_slots: { ...row().spell_slots, '2': 99 } }, { type: 'restore_spell_slot', level: '2' }))
      .toThrow('supported limit');
  });

  it('equips the selected item, replacing the slot and clearing duplicate assignments', () => {
    expect(applyPlayAction(row(), { type: 'equip_item', slot: 'main_hand', itemId: '42' }).equipped_items.main_hand).toBe('42');
    const equipped = { ...row(), equipped_items: { ...row().equipped_items, main_hand: '42', off_hand: '43' } };
    expect(applyPlayAction(equipped, { type: 'equip_item', slot: 'main_hand', itemId: '43' }).equipped_items).toMatchObject({ main_hand: '43', off_hand: null });
    expect(applyPlayAction(equipped, { type: 'unequip_item', slot: 'main_hand' }).equipped_items.main_hand).toBeNull();
  });

  it('normalizes legacy equipment and strips unsupported keys before updating', () => {
    const legacy = { ...row(), equipped_items: { main_hand: null, off_hand: null, armor: '7', head: null, feet: null, accessory: null } };
    const updated = applyPlayAction(legacy, { type: 'equip_item', slot: 'main_hand', itemId: '42' }).equipped_items;
    expect(updated.chestplate).toBe('7');
    expect(updated).not.toHaveProperty('armor');
  });

  it('maps each armor item type to its dedicated equipment slot', () => {
    expect(itemFitsSlot('Chestplate', 'chestplate')).toBe(true);
    expect(itemFitsSlot('Gauntlets', 'gauntlets')).toBe(true);
    expect(itemFitsSlot('Leggings', 'leggings')).toBe(true);
    expect(itemFitsSlot('Chestplate', 'gauntlets')).toBe(false);
  });

  it('returns only authoritative play fields', () => {
    const { classes, level, ...expected } = row();
    expect(publicPlayState({ ...row(), user_id: 'secret', background: 'private detail' })).toEqual(expected);
  });
});
