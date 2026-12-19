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
