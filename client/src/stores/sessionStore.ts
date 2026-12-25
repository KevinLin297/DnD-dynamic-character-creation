import { create } from 'zustand'
import { isAxiosError } from 'axios'
import api from '../api'
import { socket, type SessionSnapshot } from '../socket'

type SessionState = {
  sessionId: string | null
  game: SessionSnapshot | null
  error: string | null
  ended: boolean
  live: boolean
  watch: (id: string) => () => void
  retry: () => void
  refreshFallback: (() => void) | null
}

const empty = { ended: false, sessionId: null, game: null, error: null, live: false, refreshFallback: null }

export const useSessionStore = create<SessionState>((set, get) => ({
  ...empty,
  watch(id) {
    set({ ...empty, sessionId: id })
    // REST reads work across replicas without requiring sticky Socket.IO polling.
    let timer: ReturnType<typeof setInterval> | undefined
    let pending: AbortController | undefined
    const stopFallback = () => {
      clearInterval(timer)
      timer = undefined
      pending?.abort()
      pending = undefined
      set({ refreshFallback: null })
    }
    const subscribe = () => {
      stopFallback()
      if (get().ended) return
      set({ error: null, live: false })
      socket.emit('session:watch', id)
    }
    const snapshot = (game: SessionSnapshot) => {
      if (!get().ended && game.sessionId === id) set({ game, error: null })
    }
    const failed = (sessionId: string, error: string, status?: number) => {
      if (sessionId !== id || get().ended) return
      if (status === 403 || status === 404) stopFallback()
      set({ game: null, error, live: false, ended: status === 403 || status === 404 })
    }
    const refresh = async () => {
      if (pending || get().ended) return
      const request = new AbortController()
      pending = request
      try {
        const { data } = await api.get<SessionSnapshot>('/api/sessions/' + encodeURIComponent(id),
          { signal: request.signal, timeout: 10000 })
        if (request.signal.aborted) return
        if (data?.sessionId !== id || !data.encounter || !data.viewer) throw new Error('Invalid snapshot')
        snapshot(data)
      } catch (error) {
        if (!request.signal.aborted) {
          failed(id, 'Session connection interrupted.', isAxiosError(error) ? error.response?.status : undefined)
        }
      } finally {
        if (pending === request) pending = undefined
      }
    }
    const disconnected = (reason: unknown) => {
      if (reason === 'io client disconnect') {
        stopFallback()
        set({ game: null, live: false })
        return
      }
      if (timer || get().ended) return
      set({ game: null, live: false, refreshFallback: refresh })
      timer = setInterval(refresh, 5000)
      void refresh()
    }
    const live = (available: boolean) => set({ live: available })
    socket.on('connect', subscribe)
    socket.on('disconnect', disconnected)
    socket.on('connect_error', disconnected)
    socket.on('session:snapshot', snapshot)
    socket.on('session:error', failed)
    socket.on('session:live', live)
    if (socket.connected) subscribe()
    else if (!socket.active && typeof socket.auth === 'object' && socket.auth.token) socket.connect()

    return () => {
      socket.off('connect', subscribe)
      socket.off('disconnect', disconnected)
      socket.off('connect_error', disconnected)
      socket.off('session:snapshot', snapshot)
      socket.off('session:error', failed)
      socket.off('session:live', live)
      stopFallback()
      socket.disconnect()
      set(empty)
    }
  },
  retry() {
    const id = get().sessionId
    if (!id || get().ended) return
    if (socket.connected) {
      set({ error: null })
      socket.emit('session:watch', id)
    } else {
      get().refreshFallback?.()
      if (!socket.active && typeof socket.auth === 'object' && socket.auth.token) socket.connect()
    }
  },
}))
