import { describe, expect, it } from 'vitest';
import { createEmptyPlayer } from '../src/domain/character';
import { preparePlayerForSave, rollAbilities, rollCharacterHitPoints } from '../src/components/characterRolls';

describe('character rolls', () => {
  it('rolls every ability with 4d6 and drops the lowest die', () => {
    const rolls = [0, .2, .4, .9];
    let index = 0;
    const abilities = rollAbilities(() => rolls[index++ % rolls.length]);
    expect(abilities).toEqual({ str: 11, dex: 11, con: 11, int: 11, wis: 11, cha: 11 });
  });

  it('rolls class-appropriate hit points using the rolled Constitution score', () => {
    const result = rollCharacterHitPoints(['Fighter'], 3, 14, () => 0);
    expect(result).toEqual({ level: 3, maxHp: 18 });
  });

  it('promotes a level-zero draft to level one and never returns fewer than one hit point', () => {
    expect(rollCharacterHitPoints(['Wizard'], 0, 1, () => 0)).toEqual({ level: 1, maxHp: 1 });
  });
});

it('repairs a legacy 0/0 player on save without reviving a downed player', () => {
  const legacy = {...createEmptyPlayer(),id:crypto.randomUUID()};
  expect(preparePlayerForSave(legacy).max_hp).toBeGreaterThan(0);
  expect(preparePlayerForSave({...legacy,max_hp:9}).current_hp).toBe(0);
});
