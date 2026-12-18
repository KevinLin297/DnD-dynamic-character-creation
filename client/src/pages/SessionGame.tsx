import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { FiChevronLeft, FiChevronRight, FiUser } from 'react-icons/fi'
import { GiCrownedSkull, GiMonsterGrasp } from 'react-icons/gi'
import api from '../../api'
import SessionMap from '../components/SessionMap'
import PlayInfo from '../components/PlayInfo'
import EncounterPanel from '../components/EncounterPanel'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { usePlayerQuery } from '../hooks/usePlayers'
import { sessionError } from '../hooks/sessionError'
import { useSessionStore } from '../stores/sessionStore'
import './Session.css'

export default function SessionGame() {
  const sessionId = useParams().sessionId?.toLowerCase()
  const navigate = useNavigate()
  const [statsOpen, setStatsOpen] = useState(false)
  const [playOpen, setPlayOpen] = useState(false)
  const [encounterOpen, setEncounterOpen] = useState(false)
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
  const turnAction = useEncounterCommand(game ?? undefined)
  const seat = game?.encounter.players.find(entry => entry.id === game.viewer.characterId)
  const seatId = seat?.id
  const seatHp = seat?.hp
  const { refetch } = player
  useEffect(() => {
    if (seatId) void refetch()
  }, [seatId, seatHp, refetch])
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
  const { round, turn, players } = game.encounter
  const turnName = players.find(entry => entry.id === turn)?.name || 'DM (enemies)'
  const waiting = round > 0 && turn !== game.viewer.characterId
  const turnControl = round > 0 && <div className="turn-control" aria-live="polite">
    <span>Round {round} · <strong>{waiting ? turnName : 'Your turn'}</strong></span>
    {!waiting && <button disabled={turnAction.isPending} onClick={() => turnAction.mutate({ type: 'next' })}>End my turn</button>}
    {turnAction.error && <p role="alert">{sessionError(turnAction.error, 'Could not end turn.')}</p>}
  </div>
  return <section className="session-game" aria-label="Session table">
    <div className="session-board">
      <SessionMap key={`${sessionId}:${game.viewer.characterId ?? 'dm'}`} />
      <header className="table-header">
        <div className="table-header-tools">
          <aside className="table-stats" aria-label="Game stats">
            <button className="stats-toggle"
              aria-expanded={statsOpen} aria-controls="game-stats" onClick={() => setStatsOpen(!statsOpen)}>
              {statsOpen ? 'Hide game stats' : 'View game stats'}
            </button>
            <div id="game-stats" hidden={!statsOpen}>
              <dl><div><dt>Players</dt><dd>{game.characterIds.length}</dd></div>
                <div><dt>Round</dt><dd>{round || '—'}</dd></div><div><dt>Turn</dt><dd>{round ? turnName : '—'}</dd></div></dl>
            </div>
          </aside>
          {isDm && <div className="table-code">Join code <strong>{game.joinCode}</strong>
            Session ID <code>{game.sessionId}</code>
          </div>}
        </div>
        <div className="dm-seat"><span className="portrait"><GiCrownedSkull /></span>Dungeon Master
          {game.encounter.enemies.length > 0 && <ul className="enemy-seats" aria-label="Encounter enemies">
            {game.encounter.enemies.map(enemy => <li key={enemy.id}>
              <span className="enemy-icon"><GiMonsterGrasp aria-hidden="true" /></span>
              <span>{enemy.name}</span>
            </li>)}
          </ul>}
        </div>
        <div className="session-exit">
          {isDm && <button disabled={exit.isPending} onClick={() => navigate('/session')}>Back to lobby</button>}
          <button disabled={exit.isPending} onClick={() => exit.mutate()}>{isDm ? 'End session' : 'Leave session'}</button>
        </div>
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

      {isDm ? <footer className="table-console dm-console">
        <div className="dm-toolbar"><h2>DM actions</h2><div className="dm-actions">
          <button aria-expanded={encounterOpen} aria-controls="encounter-panel" onClick={() => setEncounterOpen(!encounterOpen)}>
            {encounterOpen ? 'Hide encounter' : round ? 'Manage encounter' : 'Start encounter'}
          </button>
          {['Add token', 'Reveal map'].map(label => <button key={label} disabled>{label}</button>)}
        </div></div>
        {encounterOpen && <EncounterPanel game={game} />}
      </footer> : <>
        <footer className="table-console player-console">
          <span className="portrait">{player.data?.image_url ? <img src={player.data.image_url} alt="" /> : <FiUser />}</span>
          <div><h2>{player.data?.name || 'Player info'}</h2>
            {player.data && <p>Level {player.data.level} · HP {player.data.current_hp}/{player.data.max_hp}</p>}
            {player.isError && <p>Character details unavailable</p>}
          </div>
          {!playOpen && turnControl}
        </footer>
        <aside className="player-drawer" data-open={playOpen} aria-label="Player sheet">
          <button className="play-drawer-toggle" type="button" aria-expanded={playOpen} aria-controls="player-play-display"
            onClick={() => setPlayOpen(open => !open)}>{playOpen ? <FiChevronRight /> : <FiChevronLeft />} Play display</button>
          <section className="player-play-display" id="player-play-display" aria-label="Play display" tabIndex={0} inert={!playOpen}>
            {playOpen && round > 0 && <div className="turn-banner">{turnControl}</div>}
            {player.data ? <fieldset className="session-sheet" disabled={waiting}>
              <PlayInfo key={player.data.id} info={player.data} label="Player" game={game} />
            </fieldset>
              : player.isError ? <button onClick={() => player.refetch()}>Retry loading character</button>
              : <p role="status">Loading character…</p>}
          </section>
        </aside></>}
    </div>
  </section>
}
