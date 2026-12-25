import { abilities } from './player_info';
import { abilityModifier, rollDie } from './playTools';
import type { AbilityName, EditableInfo } from './player_info';

export function rollAbilityScore(random: () => number = Math.random): number {
  const rolls = Array.from({ length: 4 }, () => rollDie(6, random)).sort((a, b) => a - b);
  return rolls.slice(1).reduce((total, roll) => total + roll, 0);
}

const hitDice: Record<string, number> = {
  barbarian: 12,
  fighter: 10, paladin: 10, ranger: 10,
  bard: 8, cleric: 8, druid: 8, monk: 8, rogue: 8, warlock: 8,
  wizard: 6, sorcerer: 6,
};

export function hitDieForClasses(classes: string[], fallback = 6) {
  const dice = classes.map(name => hitDice[name.toLowerCase()]).filter(Number.isInteger);
  return dice.length ? Math.max(...dice) : fallback;
}

export function rollCharacterHitPoints(
  classes: string[],
  level: number,
  constitution: number,
  random: () => number = Math.random,
): { level: number; maxHp: number } {
  const effectiveLevel = Math.max(1, Math.min(20, level));
  const hitDie = hitDieForClasses(classes);
  const constitutionModifier = abilityModifier(constitution);
  let maxHp = Math.max(1, hitDie + constitutionModifier);

  for (let currentLevel = 1; currentLevel < effectiveLevel; currentLevel += 1) {
    const hitDieRoll = rollDie(hitDie, random);
    maxHp += Math.max(1, hitDieRoll + constitutionModifier);
  }

  return { level: effectiveLevel, maxHp };
}

export function rollAbilities(random: () => number = Math.random): Record<AbilityName, number> {
  return Object.fromEntries(
    abilities.map((ability) => [ability, rollAbilityScore(random)]),
  ) as Record<AbilityName, number>;
}

// Manual entry can skip both generation and "Roll all abilities".
export function preparePlayerForSave(info: EditableInfo): EditableInfo {
  if (info.max_hp > 0 || (info.id && info.id !== '0')) return info;
  const { maxHp } = rollCharacterHitPoints(info.classes, info.level, info.con);
  return { ...info, current_hp: maxHp, max_hp: maxHp };
}
