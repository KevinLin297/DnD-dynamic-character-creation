import { itemFitsSlot } from '../services/playActions.js';
import { itemTypeSlots, equipmentSlots, itemTypeOptions } from '../../client/src/domain/character.ts';
import { ITEM_TYPES, EQUIPMENT_SLOTS } from '../validation/schemas.js';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { recommendedSpellSlots } from '../services/spellSlots.ts';
import attacks from '../services/attacks.json' with { type: 'json' };

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n','\n');

it('keeps the two independent Docker build contexts and encounter profiles aligned', () => {
  for (const file of ['spellSlots.ts', 'attacks.json']) {
    expect(read('../services/' + file)).toBe(read('../../client/src/components/' + file));
  }
});

it('matches every slot progression and damage range in GAME_RULES.md', () => {
  const rules = read('../../GAME_RULES.md');
  for (let level = 1; level <= 20; level++) {
    const rows = ['Wizard', 'Ranger', 'Warlock'].map(name => {
      const values = Object.values(recommendedSpellSlots({ classes: [name], level }));
      while (values.at(-1) === 0) values.pop();
      return values.join(', ') || '—';
    });
    expect(rules).toContain('| ' + [level, ...rows].join(' | ') + ' |');
  }
  for (const { name, damage, reach, die } of Object.values(attacks)) {
    expect(rules).toContain(`| ${name} | ${damage} | ${reach} ft | 1d${die}, 1–${die} HP |`);
  }
});

it('accepts the same equipment assignments in both independent builds', () => {
  expect(ITEM_TYPES).toEqual(itemTypeOptions);
  expect(EQUIPMENT_SLOTS).toEqual(equipmentSlots);
  for (const item of ITEM_TYPES) for (const slot of EQUIPMENT_SLOTS) {
    expect(itemFitsSlot(item,slot)).toBe(itemTypeSlots[item].includes(slot));
  }
});
