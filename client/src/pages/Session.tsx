import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useSessionExit, type Membership } from '../hooks/useSessionExit'
import { useMutation, useQuery } from '@tanstack/react-query'
import { GiDiceTwentyFacesTwenty, GiHoodedFigure } from 'react-icons/gi'
import api from '../api'
import { usePlayersQuery } from '../hooks/usePlayers'
import { sessionError } from '../hooks/sessionError'
import './Session.css'

export default function Session() {
  const navigate = useNavigate()
  const players = usePlayersQuery()
  const location = useLocation()
  const exit = useSessionExit()
  const memberships = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => (await api.get<Membership[]>('/api/sessions')).data,
    refetchInterval: 10000,
  })
  const [characterId, setCharacterId] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [resumeId, setResumeId] = useState('')
  const enter = useMutation({
    mutationFn: async (mode: 'create' | 'join' | 'resume') => {
      if (mode === 'resume') {
        return (await api.post<{ sessionId: string }>(`/api/sessions/${encodeURIComponent(resumeId.trim())}/resume`)).data
      }
      const path = mode === 'create' ? '/api/sessions' : '/api/sessions/join'
      const body = mode === 'join' ? { characterId, joinCode: joinCode.trim().toUpperCase() } : undefined
      return (await api.post<{ sessionId: string }>(path, body)).data
    },
    onSuccess: ({ sessionId }) => navigate(`/session/${sessionId}`),
  })
  return <section className="session-lobby">
    <h1>Session lobby</h1>
    {location.state?.ended && <p role="status">The session ended or your seat was removed.</p>}
    {memberships.isError && <p role="alert">Could not load active sessions. <button onClick={() => memberships.refetch()}>Retry</button></p>}
    {!!memberships.data?.length && <section className="active-tables">
      <h2>Active sessions</h2>
      <p>Closing a tab keeps your seat. Leave here to free your character, or end a hosted session to release everyone.</p>
      {memberships.data.map(entry => <div key={entry.sessionId}>
        <strong>{entry.role === 'dm' ? `Hosting - ${entry.joinCode}` : entry.name}</strong>
        <Link to={`/session/${entry.sessionId}`}>Return to table</Link>
        <button disabled={exit.isPending || enter.isPending} onClick={() => exit.confirmExit(entry)}>{entry.role === 'dm' ? 'End session' : 'Leave session'}</button>
      </div>)}
      {exit.error && <p role="alert">{sessionError(exit.error, 'Could not exit the session.')}</p>}
    </section>}
    <div className="lobby-cards">
      <section>
        <GiHoodedFigure aria-hidden="true" />
        <h2>Host a session</h2>
        <p>Take the Dungeon Master seat and invite players with a join code.</p>
        <button className="primary" disabled={exit.isPending || enter.isPending} onClick={() => enter.mutate('create')}>Create session</button>
        <details>
          <summary>Resume a hosted session</summary>
          <form className="resume-session" onSubmit={event => { event.preventDefault(); enter.mutate('resume') }}>
            <label>Session ID<input required placeholder="Paste your session ID" spellCheck={false}
              pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
              value={resumeId} onChange={event => setResumeId(event.target.value.trim())} /></label>
            <button disabled={exit.isPending || enter.isPending || !resumeId}>Resume session</button>
          </form>
        </details>
      </section>
      <form onSubmit={event => { event.preventDefault(); enter.mutate('join') }}>
        <GiDiceTwentyFacesTwenty aria-hidden="true" />
        <h2>Join a session</h2>
        <label>Join code<input required maxLength={6} pattern="[A-Za-z0-9]{6}" placeholder="6-character code"
          value={joinCode} onChange={event => setJoinCode(event.target.value.trim().toUpperCase())} /></label>
        <label>Player character<select required value={characterId} onChange={event => setCharacterId(event.target.value)}>
          <option value="">Choose a character</option>
          {players.data?.map(player => <option key={player.id} value={player.id}>{player.name || 'Unnamed player'}</option>)}
        </select></label>
        {players.isLoading && <p role="status">Loading characters…</p>}
        {players.isError && <p role="alert">Couldn’t load characters. <button type="button" onClick={() => players.refetch()}>Retry</button></p>}
        {players.data?.length === 0 && <Link to="/create">Create a player character</Link>}
        <button className="primary" disabled={exit.isPending || enter.isPending || !characterId || joinCode.length !== 6}>Join session</button>
      </form>
    </div>
    {enter.error && <p role="alert">{sessionError(enter.error, 'Couldn’t enter the session. Please try again.')}</p>}
  </section>
}
