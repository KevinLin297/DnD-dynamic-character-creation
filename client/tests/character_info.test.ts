import { describe, expect, it } from 'vitest';
import { classOptions, createEmptyChar } from '../src/components/character_info';

describe('characterInfo defaults', () => {
  it('creates a flat character with six zeroed ability scores', () => {
    const character = createEmptyChar();

    expect(character).toMatchObject({
      id: '0',
      type: 'Player',
      str: 0,
      dex: 0,
      con: 0,
      int: 0,
      wis: 0,
      cha: 0,
      hp: 0,
      level: 0,
    });
    expect(character).not.toHaveProperty('AS');
    expect(character.locations).toEqual([]);
    expect(character.classes).toEqual([]);
  });

  it('exposes all supported class options with matching values and labels', () => {
    expect(classOptions).toHaveLength(12);
    expect(classOptions).toEqual(expect.arrayContaining([
      { value: 'Barbarian', label: 'Barbarian' },
      { value: 'Wizard', label: 'Wizard' },
      { value: 'Rogue', label: 'Rogue' },
    ]));
  });
});
