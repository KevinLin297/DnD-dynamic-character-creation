import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import api from '../api'
import { profileQueryOptions } from '../hooks/useProfile'

type Props = { userId: string; onLogout: () => void; children: ReactNode }

export default function UsernameGate({ userId, onLogout, children }: Props) {
  const client = useQueryClient()
  const options = profileQueryOptions(userId)
  const profile = useQuery({ ...options, retry: 1 })
  const [name, setName] = useState('')
  const save = useMutation({
    mutationFn: async (username: string) => {
      const { data } = await api.put('/api/profile/username', { username })
      if (typeof data?.username !== 'string' || !data.username.trim()) throw new Error('Missing username')
      return { username: data.username }
    },
    onSuccess: async data => {
      await client.cancelQueries({ queryKey: options.queryKey })
      client.setQueryData(options.queryKey, data)
    },
    onError: error => {
      if (isAxiosError(error) && error.response?.status === 409) void profile.refetch()
    },
  })

  if (profile.data?.username?.trim()) return children
  return <main className="auth-layout">
    <form className="login-container" onSubmit={event => {
      event.preventDefault()
      if (profile.data && name.trim() && !save.isPending) save.mutate(name.trim())
    }}>
      {profile.isPending ? <p role="status">Checking your profile…</p> :
        !profile.data ? <>
          <p role="alert">Couldn’t load your profile.</p>
          <button type="button" onClick={() => profile.refetch()}>Try again</button>
        </> : <>
          <h1>Choose a username</h1>
          <label>Username
            <input autoComplete="username" required maxLength={32} value={name}
              disabled={save.isPending} onChange={event => {
                setName(event.target.value)
                save.reset()
              }} />
          </label>
          <p>Use up to 32 characters. You can’t change this name later.</p>
          {save.isError && <p role="alert">{isAxiosError(save.error) && save.error.response?.status === 409
            ? 'That username is unavailable. Try another.'
            : 'Couldn’t save your username. Please try again.'}</p>}
          <div className="button-row">
            <button disabled={!name.trim() || save.isPending}>{save.isPending ? 'Saving…' : 'Continue'}</button>
          </div>
        </>}
      <button type="button" disabled={save.isPending} onClick={onLogout}>Sign out</button>
    </form>
  </main>
}
