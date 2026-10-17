import type { AbilityName } from './player_info';

export function rollAbilityScore(random: () => number = Math.random): number {
  const rolls = Array.from({ length: 4 }, () => Math.floor(random() * 6) + 1).sort((a, b) => a - b);
  return rolls.slice(1).reduce((total, roll) => total + roll, 0);
}

function hitDieForClasses(classes: string[]): number {
  if (classes.includes('Barbarian')) return 12;
  if (classes.some((entry) => ['Fighter', 'Paladin', 'Ranger'].includes(entry))) return 10;
  if (classes.some((entry) => ['Bard', 'Cleric', 'Druid', 'Monk', 'Rogue', 'Warlock'].includes(entry))) return 8;
  return 6;
}

export function rollCharacterHitPoints(
  classes: string[],
  level: number,
  constitution: number,
  random: () => number = Math.random,
): { level: number; maxHp: number } {
  const effectiveLevel = Math.max(1, Math.min(20, level));
  const hitDie = hitDieForClasses(classes);
  const constitutionModifier = Math.floor((constitution - 10) / 2);
  let maxHp = Math.max(1, hitDie + constitutionModifier);

  for (let currentLevel = 1; currentLevel < effectiveLevel; currentLevel += 1) {
    const hitDieRoll = Math.floor(random() * hitDie) + 1;
    maxHp += Math.max(1, hitDieRoll + constitutionModifier);
  }

  return { level: effectiveLevel, maxHp };
}

export function rollAbilities(random: () => number = Math.random): Record<AbilityName, number> {
  return Object.fromEntries(
    (['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((ability) => [ability, rollAbilityScore(random)]),
  ) as Record<AbilityName, number>;
}
