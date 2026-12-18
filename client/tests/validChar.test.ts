import { describe, expect, it } from 'vitest';
import validChar from '../src/validation/validChar';

const scores = (overrides: Partial<{ str: number; dex: number; con: number; int: number; wis: number; cha: number }> = {}) => ({
  str: 10,
  dex: 10,
  con: 10,
  int: 10,
  wis: 10,
  cha: 10,
  ...overrides,
});

describe('validChar', () => {
  it('only counts the six abilities when passed a complete sheet', () => {
    const sheet = { ...scores(), max_hp: 30, current_hp: 30, name: 'Rook' };
    expect(validChar(sheet, 30, 3, ['Fighter'])).toBe('valid');
  });

  it('checks title-case classes and the absolute ability cap', () => {
    expect(validChar(scores(), 10, 2, ['Wizard', 'Rogue'])).toContain('requires at least 13 int');
    expect(validChar(scores({ dex: 21 }), 10, 19, ['Rogue'])).toContain('Ability scores exceed');
  });

  it('accepts valid scores and hit points', () => {
    expect(validChar(scores(), 6, 1, ['Wizard'])).toBe('valid');
  });

  it('allows one score above 18 when the level grants enough AS points', () => {
    expect(validChar(scores({ str: 19 }), 10, 4, ['Fighter'])).toBe('valid');
  });

  it('rejects scores above the allowed level cap', () => {
    expect(validChar(scores({ str: 19 }), 10, 1, ['Fighter'])).toContain('Ability scores exceed');
  });

  it('enforces multiclass level requirements', () => {
    expect(validChar(scores(), 10, 1, ['wizard', 'rogue'])).toContain('at level 1 is not allowed');
  });

  it('enforces class ability requirements for multiclass characters', () => {
    expect(validChar(scores({ int: 12 }), 10, 2, ['wizard', 'rogue'])).toContain('requires at least 13 int');
  });

  it('allows a fighter to qualify with strength or dexterity', () => {
    expect(validChar(scores({ dex: 13 }), 10, 2, ['fighter', 'rogue'])).toBe('valid');
  });

  it('rejects hit points above the class and level maximum', () => {
    expect(validChar(scores({ con: 10 }), 13, 1, ['Wizard'])).toContain('HP exceeds');
  });

  it('handles an empty class list with the default hit die', () => {
    expect(validChar(scores(), 12, 1, [])).toBe('valid');
  });
});
