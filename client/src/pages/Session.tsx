import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { GiDiceTwentyFacesTwenty, GiHoodedFigure } from 'react-icons/gi'
import api from '../../api'
import { usePlayersQuery } from '../hooks/usePlayers'
import { sessionError } from '../hooks/sessionError'
import './Session.css'

export default function Session() {
  const navigate = useNavigate()
  const players = usePlayersQuery()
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
    <h1>Session</h1>
    <div className="lobby-cards">
      <section>
        <GiHoodedFigure aria-hidden="true" />
        <h2>Host a session</h2>
        <p>Take the Dungeon Master seat and invite players with a join code.</p>
        <button disabled={enter.isPending} onClick={() => enter.mutate('create')}>Create session</button>
        <form className="resume-session" onSubmit={event => { event.preventDefault(); enter.mutate('resume') }}>
          <label>Session ID<input required placeholder="Paste your session ID" spellCheck={false}
            pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
            value={resumeId} onChange={event => setResumeId(event.target.value.trim())} /></label>
          <button disabled={enter.isPending || !resumeId}>Resume session</button>
        </form>
      </section>
      <form onSubmit={event => { event.preventDefault(); enter.mutate('join') }}>
        <GiDiceTwentyFacesTwenty aria-hidden="true" />
        <h2>Join a session</h2>
        <label>Join code<input required maxLength={6} pattern="[A-Za-z0-9]{6}" placeholder="6-character code"
          value={joinCode} onChange={event => setJoinCode(event.target.value.toUpperCase())} /></label>
        <label>Player character<select required value={characterId} onChange={event => setCharacterId(event.target.value)}>
          <option value="">Choose a character</option>
          {players.data?.map(player => <option key={player.id} value={player.id}>{player.name || 'Unnamed player'}</option>)}
        </select></label>
        {players.isLoading && <p role="status">Loading characters…</p>}
        {players.isError && <p role="alert">Couldn’t load characters. <button type="button" onClick={() => players.refetch()}>Retry</button></p>}
        {players.data?.length === 0 && <Link to="/create">Create a player character</Link>}
        <button disabled={enter.isPending || !characterId}>Join session</button>
      </form>
    </div>
    {enter.error && <p role="alert">{sessionError(enter.error, 'Couldn’t enter the session. Please try again.')}</p>}
  </section>
}
