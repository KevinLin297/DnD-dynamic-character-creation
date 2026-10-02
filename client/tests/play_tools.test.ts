import { describe, expect, it } from 'vitest';
import { abilityModifier, boundedLog, healthState, positiveActionAmount, rollDie, signed } from '../src/components/playTools';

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

  it('bounds newest-first session logs', () => {
    expect(boundedLog([2, 1], 3, 2)).toEqual([3, 2]);
  });

  it('classifies healthy, wounded, critical, and down hit point states', () => {
    expect(healthState(8, 10)).toBe('healthy');
    expect(healthState(5, 10)).toBe('wounded');
    expect(healthState(2, 10)).toBe('critical');
    expect(healthState(0, 10)).toBe('dead');
  });
});
