import type { SessionSnapshot } from '../socket'

export const tokenSymbols = ['default', 'shield', 'moon', 'star', 'zap', 'feather', 'eye', 'sun', 'heart'] as const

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

export function npcLabel(disposition: string, index: number) {
  return (disposition === 'friendly' ? 'A' : disposition === 'neutral' ? 'N' : 'E') + (index + 1)
}

export function mapTokens({ encounter, viewer }: SessionSnapshot) {
  const { players, enemies, round, turn } = encounter
  return [
    ...players.map((player, i) => ({ ...player, npc: false, disposition: 'friendly' as const, label: 'P' + (i + 1) })),
    ...enemies.map((enemy, i) => ({ ...enemy, npc: true, label: npcLabel(enemy.disposition, i) })),
  ].map(token => ({
    ...token,
    turn: round > 0 && (token.npc ? !turn : token.id === turn),
    canMove: !round
      ? viewer.role === 'dm' || token.id === viewer.characterId
      : !encounter.moveUsed && (viewer.role === 'dm'
        ? !turn && token.npc
        : turn === viewer.characterId && token.id === turn),
  }))
}
