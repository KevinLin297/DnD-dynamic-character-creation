import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { useSessionStore } from '../src/stores/sessionStore'
import { socket } from '../src/socket'

vi.mock('../src/socket', async () => ({
  socket: Object.assign(new (await import('node:events')).EventEmitter(), { connected: true }),
}))

afterEach(() => {
  (socket as unknown as EventEmitter).removeAllListeners()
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
