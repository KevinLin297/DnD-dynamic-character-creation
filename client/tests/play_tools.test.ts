import { describe, expect, it } from 'vitest';
import { abilityContribution, abilityModifier, boundedLog, healthState, positiveActionAmount, rerollTotal, rollDie, signed, sortInventoryByType } from '../src/components/playTools';
import { createEmptyPlayer } from '../src/components/player_info';

describe('session play tools', () => {
  it('validates bounded positive action amounts', () => {
    expect(positiveActionAmount('1')).toBe(1);
    expect(positiveActionAmount('500')).toBe(500);
    for (const value of ['', '0', '-1', '1.5', '501', ' 2 ']) expect(positiveActionAmount(value)).toBeNull();
  });

  it('calculates D&D modifiers and deterministic dice results', () => {
    expect(abilityModifier(8)).toBe(-1);
    expect(abilityModifier(10)).toBe(0);
    expect(abilityModifier(18)).toBe(4);
    expect(signed(-1)).toBe('-1');
    expect(signed(3)).toBe('+3');
    expect(rollDie(20, () => 0)).toBe(1);
    expect(rollDie(20, () => 0.999)).toBe(20);
  });

  it('replaces or adds rerolls to the displayed total', () => {
    expect(rerollTotal(12, 7, 2, false)).toBe(9);
    expect(rerollTotal(12, 7, 2, true)).toBe(19);
  });

  it('bounds newest-first session logs', () => {
    expect(boundedLog([2, 1], 3, 2)).toEqual([3, 2]);
  });

  it('classifies healthy, wounded, critical, and down hit point states', () => {
    expect(healthState(8, 10)).toBe('healthy');
    expect(healthState(5, 10)).toBe('wounded');
    expect(healthState(2, 10)).toBe('critical');
    expect(healthState(0, 10)).toBe('dead');
  });

  it('totals only equipped item modifiers with status and passive modifiers', () => {
    const info = {
      ...createEmptyPlayer(), str: 14,
      inventory: [
        { id: '1', clientId: 'one', name: 'Sword', item_type: 'Weapon' as const, description: '', quantity: 1, str_modifier: 2, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 50 },
        { id: '2', clientId: 'two', name: 'Spare', item_type: 'Weapon' as const, description: '', quantity: 1, str_modifier: 8, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 50 },
      ],
      equipped_items: { ...createEmptyPlayer().equipped_items, main_hand: '1' },
      statuses: [{ clientId: 'status', name: 'Blessed', str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 }],
      skills: [{ id: '3', clientId: 'passive', name: 'Mighty', description: 'Strong.', str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 }],
    };
    expect(abilityContribution(info, 'str')).toEqual({ base: 2, item: 2, status: 1, passive: 1, total: 6 });
  });

  it('sorts inventory by the configured item type order and then by name', () => {
    const base = createEmptyPlayer().inventory;
    const item = (clientId: string, name: string, item_type: 'Weapon' | 'Consumable') => ({
      id: '', clientId, name, item_type, description: '', quantity: 1,
      str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 0,
    });
    const items = [...base, item('potion', 'Healing', 'Consumable'), item('z', 'Zweihander', 'Weapon'), item('a', 'Axe', 'Weapon')];

    expect(sortInventoryByType(items).map((entry) => entry.name)).toEqual(['Axe', 'Zweihander', 'Healing']);
    expect(items.map((entry) => entry.name)).toEqual(['Healing', 'Zweihander', 'Axe']);
  });
});
