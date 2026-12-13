import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { FiChevronLeft, FiChevronRight, FiUser } from 'react-icons/fi'
import { GiCrownedSkull } from 'react-icons/gi'
import api from '../../api'
import { usePlayerQuery } from '../hooks/usePlayers'
import { sessionError } from '../hooks/sessionError'
import { useSessionStore } from '../stores/sessionStore'
import './Session.css'

export default function SessionGame() {
  const sessionId = useParams().sessionId?.toLowerCase()
  const navigate = useNavigate()
  const [statsOpen, setStatsOpen] = useState(true)
  const path = `/api/sessions/${sessionId}`
  const state = useSessionStore()
  const { watch } = state
  useEffect(() => {
    if (sessionId) return watch(sessionId)
  }, [sessionId, watch])
  const game = state.sessionId === sessionId ? state.game : null
  const error = state.sessionId === sessionId ? state.error : null
  const isDm = game?.viewer.role === 'dm'
  const player = usePlayerQuery(game?.viewer.characterId ?? '')
  const exit = useMutation({
    mutationFn: () => api.delete(isDm ? path : `${path}/members/me`),
    onSuccess: () => navigate('/session', { replace: true }),
  })
  if (!game) return <section className="session-status">
    <h1>Session</h1>
    {error ? <><p role="alert">{error}</p>
      <button onClick={state.retry}>Retry</button> <Link to="/session">Back to lobby</Link></>
      : <p role="status">Loading session…</p>}
  </section>

  const others = game.characterIds.filter(id => id !== game.viewer.characterId)
  return <section className="session-game" aria-label="Session table">
    <div className="session-board">
      <header className="table-header">
        <div>{isDm && <div className="table-code">Join code <strong>{game.joinCode}</strong></div>}</div>
        <div className="dm-seat"><span className="portrait"><GiCrownedSkull /></span>Dungeon Master</div>
        <button disabled={exit.isPending} onClick={() => exit.mutate()}>{isDm ? 'End session' : 'Leave session'}</button>
      </header>
      {!state.live && <p role="status">Live session updates are reconnecting…</p>}
      {exit.error && <p className="table-error" role="alert">{sessionError(exit.error, 'Couldn’t exit the session. Please try again.')}</p>}
      <aside className="table-roster" aria-label="Player seats">
        {Array.from({ length: Math.max(isDm ? 4 : 3, others.length) }, (_, index) =>
          <div className={'table-seat' + (others[index] ? '' : ' empty-seat')} key={others[index] ?? index}>
            <span className="portrait"><FiUser /></span>
            <small>{others[index] ? `Player ${game.characterIds.indexOf(others[index]) + 1}` : 'Open seat'}</small>
          </div>)}
      </aside>
      <aside className="table-stats" aria-label="Game stats">
        <button className="stats-toggle" aria-label={statsOpen ? 'Hide game stats' : 'Show game stats'}
          aria-expanded={statsOpen} aria-controls="game-stats" onClick={() => setStatsOpen(!statsOpen)}>
          {statsOpen ? <FiChevronRight /> : <FiChevronLeft />}
        </button>
        <div id="game-stats" hidden={!statsOpen}>
          <h2>Game stats</h2>
          <dl><div><dt>Players</dt><dd>{game.characterIds.length}</dd></div>
            <div><dt>Round</dt><dd>—</dd></div><div><dt>Initiative</dt><dd>—</dd></div></dl>
        </div>
      </aside>
      <footer className="table-console">
        {isDm ? <><h2>DM actions</h2><div className="dm-actions">
          {['Start encounter', 'Add token', 'Reveal map'].map(label => <button key={label} disabled>{label}</button>)}
        </div></> : <>
          <span className="portrait">{player.data?.image_url ? <img src={player.data.image_url} alt="" /> : <FiUser />}</span>
          <div><h2>{player.data?.name || 'Player info'}</h2>
            {player.data && <p>Level {player.data.level} · HP {player.data.current_hp}/{player.data.max_hp}</p>}
            {player.isError && <p>Character details unavailable</p>}
          </div>
        </>}
      </footer>
    </div>
  </section>
}
