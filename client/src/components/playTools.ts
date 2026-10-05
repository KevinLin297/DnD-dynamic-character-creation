export const DIE_SIZES = [4, 6, 8, 10, 12, 20, 100] as const;

export function positiveActionAmount(value: string, maximum = 500): number | null {
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 1 && amount <= maximum ? amount : null;
}

export function abilityModifier(score: number) {
  return Math.floor((score - 10) / 2);
}

export type AbilityContribution = { base: number; item: number; status: number; passive: number; total: number };

export function abilityContribution(info: EditableInfo, ability: AbilityName): AbilityContribution {
  const equippedIds = new Set(Object.values(info.equipped_items).filter((id): id is string => id !== null));
  const item = info.inventory.filter((entry) => equippedIds.has(String(entry.id))).reduce((total, entry) => total + entry[`${ability}_modifier`], 0);
  const status = info.statuses.reduce((total, entry) => total + entry[`${ability}_modifier`], 0);
  const passive = info.skills.reduce((total, entry) => total + entry[`${ability}_modifier`], 0);
  const base = abilityModifier(info[ability]);
  return { base, item, status, passive, total: base + item + status + passive };
}

export function signed(value: number) {
  return value >= 0 ? `+${value}` : String(value);
}

export function rollDie(sides: number, random = Math.random) {
  return Math.floor(random() * sides) + 1;
}

export function rerollTotal(currentTotal: number, die: number, modifier: number, addToTotal: boolean) {
  return addToTotal ? currentTotal + die : die + modifier;
}

export function boundedLog<T>(entries: T[], entry: T, maximum = 50) {
  return [entry, ...entries].slice(0, maximum);
}

export type HealthState = 'healthy' | 'wounded' | 'critical' | 'dead';

export function healthState(currentHp: number, maxHp: number): HealthState {
  if (currentHp <= 0) return 'dead';
  const percent = maxHp > 0 ? (currentHp / maxHp) * 100 : 0;
  if (percent <= 25) return 'critical';
  if (percent <= 50) return 'wounded';
  return 'healthy';
}
import type { AbilityName, EditableInfo } from './player_info';
