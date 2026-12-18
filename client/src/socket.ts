import { io, type Socket } from 'socket.io-client'

export type SessionSnapshot = {
  encounter: {
    round: number
    turn: string | null
    token: string
    players: { id: string; name: string; hp: number }[]
    enemies: { id: string; name: string; hp: number; maxHp: number }[]
  }
  sessionId: string
  viewer: { role: 'dm' | 'player'; characterId: string | null }
  characterIds: string[]
  joinCode?: string
}

type SessionEvents = {
  'session:snapshot': (snapshot: SessionSnapshot) => void
  'session:error': (sessionId: string, message: string) => void
  'session:live': (live: boolean) => void
}

type SessionCommands = {
  'session:watch': (sessionId: string) => void
  'session:unwatch': () => void
}

const origin = new URL(import.meta.env.VITE_API_URL || '/', window.location.origin).origin
export const socket: Socket<SessionEvents, SessionCommands> = io(origin, {
  autoConnect: false, transports: ['websocket'],
})
