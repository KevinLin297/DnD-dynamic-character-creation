import { create } from 'zustand'
import { socket, type SessionSnapshot } from '../socket'

type SessionState = {
  sessionId: string | null
  game: SessionSnapshot | null
  error: string | null
  live: boolean
  watch: (id: string) => () => void
  retry: () => void
}

const empty = { sessionId: null, game: null, error: null, live: false }

export const useSessionStore = create<SessionState>((set, get) => ({
  ...empty,
  watch(id) {
    set({ ...empty, sessionId: id })
    const subscribe = () => {
      set({ game: null, error: null, live: false })
      socket.emit('session:watch', id)
    }
    const disconnected = () => set({ game: null, live: false, error: 'Session connection interrupted.' })
    const snapshot = (game: SessionSnapshot) => {
      if (game.sessionId === id) set({ game, error: null })
    }
    const failed = (sessionId: string, error: string) => {
      if (sessionId === id) set({ game: null, error })
    }
    const live = (available: boolean) => set({ live: available })
    socket.on('connect', subscribe)
    socket.on('disconnect', disconnected)
    socket.on('connect_error', disconnected)
    socket.on('session:snapshot', snapshot)
    socket.on('session:error', failed)
    socket.on('session:live', live)
    if (socket.connected) subscribe()
    else if (!socket.active && typeof socket.auth === 'object' && socket.auth.token) disconnected()

    return () => {
      socket.off('connect', subscribe)
      socket.off('disconnect', disconnected)
      socket.off('connect_error', disconnected)
      socket.off('session:snapshot', snapshot)
      socket.off('session:error', failed)
      socket.off('session:live', live)
      if (socket.connected) socket.emit('session:unwatch')
      set(empty)
    }
  },
  retry() {
    const id = get().sessionId
    if (!id) return
    if (socket.connected) {
      set({ error: null })
      socket.emit('session:watch', id)
    } else if (typeof socket.auth === 'object' && socket.auth.token) socket.connect()
  },
}))
