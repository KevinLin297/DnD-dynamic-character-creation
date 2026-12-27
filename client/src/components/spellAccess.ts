import attacks from './attacks.json'

export function canUseAttack(key: keyof typeof attacks, classes: string[]) {
  const profile = attacks[key]
  if (!('classes' in profile)) return true
  return classes.some(name => profile.classes.some(required =>
    required.toLowerCase() === name.trim().toLowerCase()))
}
