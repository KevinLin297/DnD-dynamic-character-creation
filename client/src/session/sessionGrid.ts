import type { SessionSnapshot } from '../socket'

export const tokenSymbols = ['default', 'shield', 'moon', 'star', 'zap', 'feather', 'eye', 'sun', 'heart'] as const

export function distanceFeet(a?: number | null, b?: number | null) {
  if (a == null || b == null) return Infinity
  return 5 * Math.max(Math.abs(a % 16 - b % 16), Math.abs(Math.floor(a / 16) - Math.floor(b / 16)))
}

export function coordinate(cell: number) {
  return String.fromCharCode(65 + cell % 16) + (Math.floor(cell / 16) + 1)
}

export function adjacentCell(cell: number, key: string) {
  switch (key) {
    case 'ArrowUp': return cell >= 16 ? cell - 16 : cell
    case 'ArrowDown': return cell < 176 ? cell + 16 : cell
    case 'ArrowLeft': return cell % 16 ? cell - 1 : cell
    case 'ArrowRight': return cell % 16 === 15 ? cell : cell + 1
  }
}

export function temperament(npc: { hp?: number, disposition?: string, type?: string, current_hp?: number }) {
  if ((npc.hp ?? npc.current_hp) === 0) return 'corpse'
  return npc.disposition ?? (npc.type === 'Non-Player Ally' ? 'friendly' : npc.type === 'Non-Player Neutral' ? 'neutral' : 'enemy')
}

export function npcLabel(disposition: string, index: number) {
  return (disposition === 'corpse' ? 'C' : disposition === 'friendly' ? 'A' : disposition === 'neutral' ? 'N' : 'E') + (index + 1)
}

export function mapTokens({ encounter, viewer }: SessionSnapshot) {
  const { players, enemies, round, turn } = encounter
  return [
    ...players.map((player, i) => ({ ...player, npc: false, disposition: 'friendly' as const, label: 'P' + (i + 1) })),
    ...enemies.map((enemy, i) => ({ ...enemy, npc: true, disposition: temperament(enemy), label: npcLabel(temperament(enemy), i) })),
  ].map(token => ({
    ...token,
    turn: round > 0 && (token.npc ? token.hp > 0 && encounter.npcTurn === token.id : token.id === turn),
    canMove: token.hp > 0 && (!round
      ? viewer.role === 'dm' || token.id === viewer.characterId
      : !encounter.moveUsed && (viewer.role === 'dm'
        ? !turn && token.npc && encounter.npcTurn === token.id
        : turn === viewer.characterId && token.id === turn)),
  }))
}

export function canTarget(game: SessionSnapshot, actor: string, token: ReturnType<typeof mapTokens>[number]) {
  if (token.id === actor) return false
  if (token.hp > 0) return true
  return game.viewer.role === 'dm' && game.encounter.round > 0 &&
    game.encounter.npcTurn === actor && !token.npc &&
    'saveAttempts' in token && (token.saveAttempts ?? 6) < 6
}

// Eight-way movement costs one square. Both side squares must be clear
// for a diagonal, so walls cannot be bypassed by clipping their corners.
export function movementSteps(origin: number | null, blocked: Set<number>) {
  const steps = Array<number>(192).fill(Infinity)
  if (origin == null) return steps.map((_, cell) => blocked.has(cell) ? Infinity : 0)
  const queue = [origin]
  steps[origin] = 0
  for (const cell of queue) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const next = cell + dx + dy * 16
        if (cell % 16 + dx < 0 || cell % 16 + dx >= 16 || next < 0 || next >= 192) continue
        if (steps[next] !== Infinity || blocked.has(next) || blocked.has(cell + dx) || blocked.has(cell + dy * 16)) continue
        steps[next] = steps[cell] + 1
        queue.push(next)
      }
    }
  }
  return steps
}
