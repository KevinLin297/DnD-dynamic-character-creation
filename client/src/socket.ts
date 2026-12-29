import { io, type Socket } from 'socket.io-client'

export type TokenSymbol = typeof import('./session/sessionGrid').tokenSymbols[number]

export type Disposition = 'friendly' | 'neutral' | 'enemy'
export type EncounterNpc = {
  id: string
  name: string
  icon: TokenSymbol
  cell: number | null
  hp: number
  maxHp: number
  disposition: Disposition
  classes?: string[]
  slots?: Record<string, number>
  sourceNpcId?: string | null
}

export type Terrain = {
  area: number
  biome: 'Woodland' | 'Highlands' | 'Ruins' | 'Desert' | 'Glacier' | 'Marsh' | 'Volcanic'
  blocked: number[]
  items: { cell: number; name: string; type: string }[]
}

export type SessionSnapshot = {
  encounter: {
    terrain?: Terrain
    dmIcon: TokenSymbol
    moveUsed: boolean
    actionUsed: boolean
    round: number
    turn: string | null
    npcTurn?: string | null
    token: string
    players: { id: string; name: string; icon: TokenSymbol; cell: number | null; hp: number; saveAttempts?: number }[]
    enemies: EncounterNpc[]
  }
  sessionId: string
  viewer: { role: 'dm' | 'player'; characterId: string | null }
  characterIds: string[]
  sheetRevision?: string
  joinCode?: string
}

type SessionEvents = {
  'session:snapshot': (snapshot: SessionSnapshot) => void
  'session:error': (sessionId: string, message: string, status?: number) => void
  'session:live': (live: boolean) => void
}

type SessionCommands = {
  'session:watch': (sessionId: string) => void
  'session:unwatch': () => void
}

const origin = new URL(import.meta.env.VITE_API_URL || '/', window.location.origin).origin
export const socket: Socket<SessionEvents, SessionCommands> = io(origin, {
  autoConnect: false, transports: ['websocket'],
  timeout: 8000, reconnectionDelayMax: 30000,
})
