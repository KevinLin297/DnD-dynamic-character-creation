import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { useSessionStore } from '../src/stores/sessionStore'
import { socket } from '../src/socket'
import api from '../src/api'

vi.mock('../src/api', () => ({ default: { get: vi.fn() } }))

vi.mock('../src/socket', async () => ({
  socket: Object.assign(new (await import('node:events')).EventEmitter(), { connected: true, disconnect: vi.fn(), connect: vi.fn() }),
}))

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  socket.connected = true
  ;(socket as unknown as EventEmitter).removeAllListeners()
  useSessionStore.setState(useSessionStore.getInitialState(), true)
})

it('watches again on reconnect, clears lost access, and cleans up on navigation', () => {
  const events = socket as unknown as EventEmitter
  const watch = vi.fn()
  events.on('session:watch', watch)
  const stop = useSessionStore.getState().watch('current')
  const game = { sessionId: 'current', viewer: { role: 'dm', characterId: null }, characterIds: [] }
  events.emit('session:snapshot', { ...game, sessionId: 'previous' })
  expect(useSessionStore.getState().game).toBeNull()
  events.emit('session:snapshot', game)
  expect(useSessionStore.getState().game).toEqual(game)
  vi.mocked(api.get).mockResolvedValueOnce({ data: game })
  events.emit('disconnect')
  expect(useSessionStore.getState().game).toBeNull()
  events.emit('connect')
  expect(watch.mock.calls).toEqual([['current'], ['current']])
  events.emit('session:error', 'current', 'User not in session')
  expect(useSessionStore.getState().error).toBe('User not in session')
  stop()
  for (const event of ['connect', 'disconnect', 'connect_error', 'session:snapshot', 'session:error', 'session:live']) {
    expect(events.listenerCount(event)).toBe(0)
  }
  events.emit('session:snapshot', game)
  expect(useSessionStore.getState().sessionId).toBeNull()
  expect(useSessionStore.getState().game).toBeNull()
})

it('uses one HTTP fallback per watch, then cancels stale responses on reconnect', async () => {
  vi.useFakeTimers()
  const events = socket as unknown as EventEmitter
  socket.connected = false
  socket.auth = { token: 'test' }
  const game = { sessionId: 'table', viewer: { role: 'dm' }, encounter: {} }
  vi.mocked(api.get).mockResolvedValueOnce({ data: game }).mockResolvedValueOnce({ data: game })
  const stop = useSessionStore.getState().watch('table')
  expect(socket.connect).toHaveBeenCalledOnce()
  events.emit('connect_error', new Error('upgrade failed'))
  events.emit('connect_error', new Error('retry'))
  await vi.advanceTimersByTimeAsync(0)
  expect(useSessionStore.getState().game).toEqual(game)
  expect(api.get).toHaveBeenCalledTimes(1)
  expect(api.get).toHaveBeenCalledWith('/api/sessions/table', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  vi.advanceTimersByTime(5000)
  socket.connected = true
  events.emit('connect')
  events.emit('session:snapshot', { ...game, liveUpdate: true })
  await vi.advanceTimersByTimeAsync(10000)
  expect(api.get).toHaveBeenCalledTimes(2)
  expect(useSessionStore.getState().game).toMatchObject({ liveUpdate: true })
  stop()
  expect(socket.disconnect).toHaveBeenCalledOnce()
})

it('stops HTTP reads after losing membership', async () => {
  vi.useFakeTimers()
  const stop = useSessionStore.getState().watch('table')
  vi.mocked(api.get).mockRejectedValueOnce({ isAxiosError: true, response: { status: 403 } })
  ;(socket as unknown as EventEmitter).emit('disconnect', 'transport close')
  await vi.advanceTimersByTimeAsync(10000)
  expect(useSessionStore.getState()).toMatchObject({ ended: true, game: null })
  expect(api.get).toHaveBeenCalledTimes(1)
  stop()
})

it.each([403, 404])('clears revoked tables and ignores stale snapshots after status %i', status => {
  const events = socket as unknown as EventEmitter
  const stop = useSessionStore.getState().watch('table')
  const game = { sessionId: 'table' }
  events.emit('session:snapshot', game)
  events.emit('session:error', 'previous', 'Session not found', status)
  expect(useSessionStore.getState().game).toEqual(game)
  events.emit('session:error', 'table', 'Failed read', 500)
  expect(useSessionStore.getState().ended).toBe(false)
  useSessionStore.getState().retry()
  events.emit('session:snapshot', game)
  events.emit('session:error', 'table', 'No access', status)
  events.emit('session:snapshot', game)
  expect(useSessionStore.getState()).toMatchObject({ ended: true, live: false, game: null })
  stop()
  expect(useSessionStore.getState().ended).toBe(false)
})
