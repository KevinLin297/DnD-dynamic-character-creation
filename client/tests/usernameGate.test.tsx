// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import UsernameGate from '../src/components/UsernameGate'
import Settings from '../src/pages/Settings'
import { readPreferences } from '../src/preferences'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('../src/api', () => ({ default: api }))
vi.mock('../src/supabaseClient', () => ({ supabase: {} }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.documentElement.classList.remove('reduce-motion')
  vi.resetAllMocks()
})

function open(username: string | null) {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  api.get.mockResolvedValue({ data: { username } })
  const client = new QueryClient()
  render(<QueryClientProvider client={client}>
    <MemoryRouter>
      <UsernameGate userId="owner" onLogout={vi.fn()}>
        <Settings user={{ id: 'owner', email: 'test@example.com' } as User} />
      </UsernameGate>
    </MemoryRouter>
  </QueryClientProvider>)
}

it('opens settings for a returning account and saves preferences without a profile write', async () => {
  open('Mage')
  await screen.findByText('Mage')
  expect(screen.queryByLabelText('Username')).toBeNull()
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '/session' } })
  fireEvent.click(screen.getByRole('switch'))
  expect(readPreferences('owner')).toEqual({ startPage: '/session', reduceMotion: true })
  expect(api.put).not.toHaveBeenCalled()
})

it.each([null, '   '])('requires a confirmed username for an incomplete profile (%s)', async username => {
  open(username)
  api.put.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { username: 'Bard' } })
  const input = await screen.findByLabelText('Username')
  fireEvent.change(input, { target: { value: '   ' } })
  const submit = screen.getByText('Continue') as HTMLButtonElement
  expect(submit.disabled).toBe(true)
  fireEvent.change(input, { target: { value: ' Bard ' } })
  fireEvent.click(submit)
  await screen.findByRole('alert')
  expect(screen.queryByText('Settings')).toBeNull()
  expect(api.put).toHaveBeenCalledWith('/api/profile/username', { username: 'Bard' })
  fireEvent.click(submit)
  await screen.findByText('Bard')
  expect(api.get).toHaveBeenCalledTimes(1)
})
