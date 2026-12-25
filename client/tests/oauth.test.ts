import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finishLogin, startGoogleLogin } from '../src/oauth'
import { readPreferences, savePreferences } from '../src/preferences'

const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}))
vi.mock('../src/supabaseClient', () => ({ supabase: { auth } }))

const origin = 'https://app.example'
const callback = origin + '/auth/callback'
const toggle = vi.fn()

beforeEach(() => {
  const storage = new Map()
  vi.stubGlobal('window', { location: { origin } })
  vi.stubGlobal('document', { documentElement: { classList: { toggle } } })
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe('Google sign-in', () => {
  it('requests a same-origin callback and propagates provider errors', async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: new Error('disabled') })
    await expect(startGoogleLogin()).rejects.toThrow('disabled')
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google', options: { redirectTo: callback },
    })
  })

  it.each(['', '?error=access_denied', '?code=x#error=denied'])('rejects incomplete callbacks %s', async suffix => {
    await expect(finishLogin(new URL(callback + suffix))).rejects.toThrow()
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('requires a session from the code exchange', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null })
    await expect(finishLogin(new URL(callback + '?code=expired'))).rejects.toThrow()
  })

  it('uses the signed-in account preferences and ignores redirect parameters', async () => {
    savePreferences('a', { startPage: '/session', reduceMotion: true })
    expect(toggle).toHaveBeenCalledWith('reduce-motion', true)
    expect(readPreferences('b')).toEqual({ startPage: '/home', reduceMotion: false })
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: 'a' } } }, error: null,
    })
    await expect(finishLogin(new URL(callback + '?code=abc&next=https://example.org'))).resolves.toBe('/session')
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc')
  })

  it.each(['bad json', '{"startPage":"//example.org","reduceMotion":"false"}'])('defaults safely for %s', value => {
    localStorage.setItem('preferences:a', value)
    expect(readPreferences('a')).toEqual({ startPage: '/home', reduceMotion: false })
  })
})
