import { randomInt } from 'node:crypto';
import attacks from './attacks.json' with { type: 'json' };

export function rollDamage(attack) {
  return randomInt(1, attacks[attack].die + 1);
}

export function rollSave() {
  return randomInt(1, 21);
}
