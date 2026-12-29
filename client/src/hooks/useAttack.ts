import { useState } from 'react'
import { canUseAttack } from '../components/spellAccess'
import attacks from '../components/attacks.json'
import { spellLevels } from '../components/player_info'
import { canTarget, distanceFeet, mapTokens } from '../session/sessionGrid'
import type { SessionSnapshot } from '../socket'

export function useAttack(game: SessionSnapshot | undefined, actor: string, target: string, classes: string[], slots?: Record<string, number>) {
  const [selected, choose] = useState<keyof typeof attacks>('bow')
  const attack = canUseAttack(selected, classes) ? selected : 'bow'
  const profile = attacks[attack]
  const slot = spellLevels.find(level => (slots?.[level] ?? 0) > 0)
  const casting = 'spell' in profile
  const tokens = game && mapTokens(game)
  const victim = tokens?.find(t => t.id === target)
  const source = tokens?.find(t => t.id === actor)
  const distance = victim && distanceFeet(source?.cell, victim.cell)
  const unavailable = (casting && !slot) || (game && (!source?.hp || !victim || !canTarget(game, actor, victim) ||
    distance === undefined || distance > profile.reach || (game.encounter.round > 0 && !source.turn)))
  return {
    picker: { classes, attack, choose, distance, slot },
    fields: { attack, ...(casting ? { slot } : {}) },
    damageDie: profile.die,
    unavailable: Boolean(unavailable),
  }
}
