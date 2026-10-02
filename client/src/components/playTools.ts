export const DIE_SIZES = [4, 6, 8, 10, 12, 20, 100] as const;

export function positiveActionAmount(value: string, maximum = 500): number | null {
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 1 && amount <= maximum ? amount : null;
}

export function abilityModifier(score: number) {
  return Math.floor((score - 10) / 2);
}

export function signed(value: number) {
  return value >= 0 ? `+${value}` : String(value);
}

export function rollDie(sides: number, random = Math.random) {
  return Math.floor(random() * sides) + 1;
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
