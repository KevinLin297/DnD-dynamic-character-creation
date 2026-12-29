import { abilities, abilityBonusPoints, type AbilityName } from '../components/player_info';
import { hitDieForClasses } from '../components/characterRolls';
import { abilityModifier } from '../components/playTools';

export default function validChar(
  abilityScores: Record<AbilityName, number>,
  maxHp: number | null,
  level: number,
  classes: string[],
) {
  const extraPoints = abilityBonusPoints(level);
  const spent = abilities.reduce((sum, key) => sum + Math.max(0, abilityScores[key] - 18), 0);
  if (spent > extraPoints || abilities.some(key => abilityScores[key] > 20)) {
    return "Ability scores exceed the maximum allowed for the character's level. Please adjust your scores or increase level";
  }

  const classRequirements = {
    fighter: { str: 13, dex: 13 },
    rogue: { dex: 13 },
    wizard: { int: 13 },
    cleric: { wis: 13 },
    barbarian: { str: 13 },
    bard: { cha: 13 },
    druid: { wis: 13 },
    monk: { dex: 13, wis: 13 },
    paladin: { str: 13, cha: 13 },
    ranger: { dex: 13, wis: 13 },
    sorcerer: { cha: 13 },
    warlock: { cha: 13 }
  };

  type ClassName = keyof typeof classRequirements;
  const charClasses = classes.map(name => name.trim().toLowerCase()) as ClassName[];

  if (classes.length > 1) {
    if (classes.length > level) {
      return `Multiclassing into ${classes.length} classes at level ${level} is not allowed. Please adjust your classes or level`;
    }
    for (const charClass of charClasses) {
      const requirements = classRequirements[charClass];
      if (requirements) {
        if (charClass === "fighter") {
          if (abilityScores.str < 13 && abilityScores.dex < 13) {
            return `Multiclassing into ${charClass} requires at least 13 Strength or Dexterity. Please adjust your scores or choose different classes`;
          }
        } else {
          for (const [attr, minValue] of Object.entries(requirements)) {
            const attrKey = attr as AbilityName;
            if (abilityScores[attrKey] < minValue) {
              return `Multiclassing into ${charClass} requires at least ${minValue} ${attrKey}. Please adjust your scores or choose different classes`;
            }
          }
        }
      }
    }
  }

  // Sheets without a known class can use the largest hit die.
  const maxHP = level * Math.max(1, hitDieForClasses(classes, 12) + abilityModifier(abilityScores.con));
  if (maxHp !== null && maxHp > maxHP && maxHP > 0) {
    return `HP exceeds the maximum allowed for the character's class and level. Please adjust your HP, level, or constitution score.`;
  }

  return "valid";
}
