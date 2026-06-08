// will ensure numeric values are valid based on level and class requirements

export default function validChar(
  AS: {
    strength: number;
    dexterity: number;
    constitution: number;
    intelligence: number;
    wisdom: number;
    charisma: number;
  },
  hp: number,
  level: number,
  classes: string[]
) {  
  //maximum score for any attr is 18 at level 1, cap at 20 for any level

  // for now only level affects AS
  // Validate HP based on level and class
  // only require AS mins if multiclassing
  // ASI gain differs by class for now just +1 at set levels of 4, 8, 12 , 16, 19
  let extraAS = 
    level >= 19 ? 5 :
    level >= 16 ? 4 :
    level >= 12 ? 3 :
    level >= 8 ? 2 :
    level >= 4 ? 1 : 0;

  const classRequirements = {
    fighter: { strength: 13, dexterity : 13 },
    rogue: { dexterity: 13 },
    wizard: { intelligence: 13 },
    cleric: { wisdom: 13 },
    barbarian: { strength: 13 },
    bard: { charisma: 13 },
    druid: { wisdom: 13 },
    monk: { dexterity: 13, wisdom: 13 },
    paladin: { strength: 13, charisma: 13 },
    ranger: { dexterity: 13, wisdom: 13 },
    sorcerer: { charisma: 13 },
    warlock: { charisma: 13 }
  };

  type ClassName = keyof typeof classRequirements;
  const charClasses = classes as ClassName[];

  type AbilityScore = keyof typeof AS;
  // Check for ability score limits and calculate extra AS from level
  for (const [key, value] of Object.entries(AS)) {
    if (value > 18 && extraAS > 0) {
      extraAS = extraAS - (value - 18);
      if (extraAS < 0) {
        return "Ability scores exceed the maximum allowed for the character's level. Please adjust your scores or increase level.";
      }
    }else if (extraAS <= 0 && value > 18) {
      return "Ability scores exceed the maximum allowed for the character's level. Please adjust your scores or increase level.";
    }
  }

  // Multiclassing requirements
  if (classes.length > 1) {
    console.log("Multiclassing detected. Validating class requirements...");
    if (classes.length > level){
      return `Multiclassing into ${classes.length} classes at level ${level} is not allowed. Please adjust your classes or level.`;
    }
    for (const charClass of charClasses) {
      const requirements = classRequirements[charClass];
      if (requirements) {
        if (charClass === "fighter") {
          if (AS.strength < 13 && AS.dexterity < 13) {
            return `Multiclassing into ${charClass} requires at least 13 Strength or Dexterity. Please adjust your scores or choose different classes.`;
          }
        }
        else{
          for (const [attr, minValue] of Object.entries(requirements)) {
            const attrKey = attr as AbilityScore;
            if (AS[attrKey] < minValue) {
              return `Multiclassing into ${charClass} requires at least ${minValue} ${attrKey}. Please adjust your scores or choose different classes.`;
            }
          }
        }
      }
    }
  }

  // Validate HP based on class and level (simplified)
  let constitutionBonus = Math.floor((AS.constitution - 10) / 2);
  let maxHP = 0;
  if (classes.includes("Barbarian")) {
    maxHP = 12 + constitutionBonus + (level - 1) * (12 + constitutionBonus);
  }
  else if (classes.includes("Fighter") || classes.includes("Paladin") || classes.includes("Ranger")) {
    maxHP = 10 + constitutionBonus + (level - 1) * (10 + constitutionBonus);
  }
  else if (classes.includes("Cleric") || classes.includes("Druid") || classes.includes("Monk") || classes.includes("Rogue") || classes.includes("Bard") || classes.includes("Warlock")) {
    maxHP = 8 + constitutionBonus + (level - 1) * (8 + constitutionBonus);
  }
  else if (classes.includes("Wizard") || classes.includes("Sorcerer")) {
    maxHP = 6 + constitutionBonus + (level - 1) * (6 + constitutionBonus);
  }
  else{
    maxHP = 12 + constitutionBonus + (level - 1) * (12 + constitutionBonus);
  }

  if (hp > maxHP && maxHP > 0) {
    console.log( `HP: ${hp}, Max HP: ${maxHP}, Constitution Bonus: ${constitutionBonus}, Level: ${level}, Classes: ${classes}` );
    return `HP exceeds the maximum allowed for the character's class and level. Please adjust your HP, level, or constitution score.`;
  }

  return "valid";
}