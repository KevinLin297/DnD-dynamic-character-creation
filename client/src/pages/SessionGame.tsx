import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FiCopy, FiSettings, FiUsers, FiX, FiBookOpen, FiShield } from 'react-icons/fi'
import EncounterNpcSheet from '../session/EncounterNpcSheet'
import PartyPanel from '../session/PartyPanel'
import TokenIcon from '../session/TokenIcon'
import { useSessionExit } from '../hooks/useSessionExit'
import SessionMap from '../session/SessionMap'
import PlayInfo from '../components/PlayInfo'
import EncounterPanel from '../session/EncounterPanel'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { usePlayerQuery } from '../hooks/usePlayers'
import { sessionError } from '../hooks/sessionError'
import { useSessionStore } from '../stores/sessionStore'
import './Session.css'

export default function SessionGame() {
  const sessionId = useParams().sessionId?.toLowerCase()
  const navigate = useNavigate()
  const [panel, setPanel] = useState('')
  const [sheetId, setSheetId] = useState('')
  const [selected, select] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const client = useQueryClient()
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
  const seatName = seat?.name
  const { refetch } = player
  useEffect(() => {
    if (seatId) void refetch()
  }, [seatId, seatHp, seatName, refetch])
  const exit = useSessionExit()
  useEffect(() => {
    if (state.sessionId !== sessionId || !state.ended) return
    void client.invalidateQueries({ queryKey: ['players'] })
    void client.invalidateQueries({ queryKey: ['sessions'] })
    navigate('/session', { replace: true, state: { ended: true } })
  }, [state.sessionId, state.ended, sessionId, client, navigate])
  if (!game) return <section className="session-status">
    <h1>Session</h1>
    {error ? <><p role="alert">{error}</p>
      <button onClick={state.retry}>Retry</button> <Link to="/session">Back to lobby</Link></>
      : <p role="status">Loading session…</p>}
  </section>

  const { round, turn, players, actionUsed, moveUsed } = game.encounter
  const waiting = round > 0 && turn !== game.viewer.characterId
  const npc = game.encounter.enemies.find(entry => entry.id === sheetId)
  function openNpc(id: string) {
    setSheetId(id)
    setPanel('NPC sheet')
  }
  const current = players.find(entry => entry.id === turn)?.name || 'DM (NPCs)'
  const joinCode = game.joinCode
  const exitLabel = isDm ? 'End session' : 'Leave session'
  const tools = [
    { name: 'Party', icon: <FiUsers /> },
    isDm ? { name: 'Encounter', icon: <FiShield /> } : { name: 'Sheet', icon: <FiBookOpen /> },
    { name: 'Session', icon: <FiSettings /> },
  ]
  function copyField(label: string, value: string) {
    return <div className="copy-field"><span>{label}</span>
      <code>{value}</code>
      <button aria-label={`Copy ${label}`} onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopyStatus(`${label} copied`)
        } catch { setCopyStatus('Select the text and copy it manually.') }
      }}><FiCopy /></button>
    </div>
  }
  return <section className="session-game" aria-label="Session table" onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      if (panel) setPanel('')
      else select('')
    }
  }}>
    <header className="table-header">
      <div className="table-title">
        <strong><TokenIcon icon={isDm ? game.encounter.dmIcon : seat?.icon ?? 'default'} label="" /> {isDm ? 'Dungeon Master' : seat?.name || 'Player'}</strong>
        <small>{state.live ? 'Live' : 'Refreshing every 5s'} · {isDm ? `Join code ${game.joinCode}` : `${seat?.hp ?? '–'} HP`}</small>
      </div>
      <div className="turn-control" aria-live="polite">
        <span>{round ? `Round ${round} · ${waiting ? current : 'Your turn'}` : 'Exploration'}</span>
        {round > 0 && <div className="turn-budget" aria-label="Current turn">
          <b data-used={moveUsed}>Move {moveUsed ? '0/1' : '1/1'}</b>
          <b data-used={actionUsed}>Action {actionUsed ? '0/1' : '1/1'}</b>
        </div>}
        {round > 0 && !waiting && <div className="turn-buttons">
          <button disabled={actionUsed || turnAction.isPending} title="Spend the action for a task resolved at the table"
            onClick={() => turnAction.mutate({ type: 'action' })}>Use action</button>
          <button className="primary" disabled={turnAction.isPending}
          onClick={() => turnAction.mutate({ type: 'next' })}>{isDm ? 'End DM turn' : 'End my turn'}</button>
        </div>}
      </div>
      <nav aria-label="Table tools">{tools.map(tool =>
        <button key={tool.name} aria-expanded={panel === tool.name}
          onClick={() => setPanel(panel === tool.name ? '' : tool.name)}>
          {tool.icon}{tool.name}
        </button>)}</nav>
    </header>
    {turnAction.error && <p role="alert">{sessionError(turnAction.error, 'Could not update turn.')}</p>}
    <div className="table-body">
      <SessionMap key={game.sessionId} game={game} selected={selected} select={select} openNpc={openNpc} />
      <aside className="table-drawer" hidden={!panel} data-panel={panel} aria-label={panel || 'Table tools'}>
        <header><h2>{panel}</h2><button aria-label="Close panel" onClick={() => setPanel('')}><FiX /></button></header>
        {panel === 'Party' && <PartyPanel game={game} openNpc={openNpc} inspect={id => { select(id); setPanel('') }} />}
        {panel === 'Session' && <div className="table-section">
          {isDm && joinCode && <>
            {copyField('Join code', joinCode)}
            {copyField('Session ID', game.sessionId)}
            <p role="status">{copyStatus}</p>
            <p>Share the code with players. Save the ID to resume as DM.</p>
          </>}
          <p>Each turn allows one move and one action. All NPCs share the DM turn. Damage dealt, healing or spending a spell slot uses the action. Use action records a manually resolved task.</p>
          <p>Drag to pan when zoomed in. Select a token and then an empty square.
            {isDm ? ' Move NPCs on the DM turn or any token in exploration.' : ' During encounters, move your character on your turn.'}</p>
          <button disabled={exit.isPending} onClick={() => exit.confirmExit({ sessionId: game.sessionId, role: game.viewer.role })}>{exitLabel} and return to lobby</button>
          {exit.error && <p role="alert">{sessionError(exit.error, 'Could not exit the session.')}</p>}
        </div>}
        {isDm && panel === 'NPC sheet' && (npc
          ? <EncounterNpcSheet key={npc.id} game={game} npc={npc} />
          : <p role="status">This NPC is no longer in the encounter.</p>)}
        {isDm ? <div hidden={panel !== 'Encounter'}><EncounterPanel game={game} openNpc={openNpc} /></div> :
          <div hidden={panel !== 'Sheet'} className="player-play-display">
            {waiting && <p>Viewing only until your turn.</p>}
            {player.data ? <fieldset className="session-sheet" disabled={waiting}>
              <PlayInfo key={player.data.id} info={player.data} label="Player" game={game} />
            </fieldset>
              : player.isError ? <button onClick={() => player.refetch()}>Retry loading character</button>
              : <p role="status">Loading character…</p>}
          </div>}
      </aside>
    </div>
  </section>
}
