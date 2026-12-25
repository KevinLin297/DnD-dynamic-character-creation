// Keep both Docker build contexts in sync. See GAME_RULES.md and rules.test.js.
const spellLevels = ['1','2','3','4','5','6','7','8','9'] as const;
type SpellSlots = Record<typeof spellLevels[number], number>;

const fullCasterSlots: readonly (readonly number[])[] = [
  [],
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2],
  [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

const halfCasterSlots: readonly (readonly number[])[] = [
  [], [], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2],
  [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2],
  [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2],
];

const fullCasters = new Set(['bard', 'cleric', 'druid', 'sorcerer', 'wizard']);
const halfCasters = new Set(['paladin', 'ranger']);

function emptySpellSlots(): SpellSlots {
  return Object.fromEntries(spellLevels.map((level) => [level, 0])) as SpellSlots;
}

function slotsForTable(table: readonly (readonly number[])[], level: number): SpellSlots {
  const slots = emptySpellSlots();
  const row = table[Math.max(0, Math.min(20, level))] || [];
  row.forEach((count, index) => { slots[spellLevels[index]] = count; });
  return slots;
}

function pactMagicSlots(level: number): SpellSlots {
  const slots = emptySpellSlots();
  if (level < 1) return slots;
  const slotLevel = level < 3 ? 1 : level < 5 ? 2 : level < 7 ? 3 : level < 9 ? 4 : 5;
  const count = level === 1 ? 1 : level < 11 ? 2 : level < 17 ? 3 : 4;
  slots[String(slotLevel) as keyof SpellSlots] = count;
  return slots;
}

/** Uses D&D 5e full-caster, half-caster, multiclass, and Pact Magic progressions. */
export function recommendedSpellSlots(info: { classes: string[], level: number }): SpellSlots {
  const classes = [...new Set(info.classes.map((entry) => entry.trim().toLowerCase()).filter(Boolean))];
  const level = Math.max(0, Math.min(20, info.level));
  if (classes.length === 0 || level === 0) return emptySpellSlots();

  if (classes.length === 1) {
    if (fullCasters.has(classes[0])) return slotsForTable(fullCasterSlots, level);
    if (halfCasters.has(classes[0])) return slotsForTable(halfCasterSlots, level);
    if (classes[0] === 'warlock') return pactMagicSlots(level);
    return emptySpellSlots();
  }

  // Per-class levels are not stored, so distribute total levels evenly in list order.
  const baseLevels = Math.floor(level / classes.length);
  const remainder = level % classes.length;
  let casterLevel = 0;
  const combined = emptySpellSlots();

  classes.forEach((className, index) => {
    const classLevel = baseLevels + (index < remainder ? 1 : 0);
    if (fullCasters.has(className)) casterLevel += classLevel;
    if (halfCasters.has(className)) casterLevel += Math.floor(classLevel / 2);
    if (className === 'warlock') {
      const pactSlots = pactMagicSlots(classLevel);
      spellLevels.forEach((spellLevel) => { combined[spellLevel] += pactSlots[spellLevel]; });
    }
  });

  const sharedSlots = slotsForTable(fullCasterSlots, casterLevel);
  spellLevels.forEach((spellLevel) => { combined[spellLevel] += sharedSlots[spellLevel]; });
  return combined;
}
