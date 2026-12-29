import DeathSaves from '../components/DeathSaves'
import type { PlaySection } from '../components/playSections'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FiCopy, FiSettings, FiChevronRight, FiUsers, FiBookOpen, FiShield } from 'react-icons/fi'
import CloseButton from '../components/CloseButton'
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
  const [section, setSection] = useState<PlaySection>('Actions')
  const drawer = useRef<HTMLElement>(null)
  const [sheetId, setSheetId] = useState('')
  const [selected, select] = useState('')
  const [dismissed, dismiss] = useState('waiting')
  const [saveNotice, setSaveNotice] = useState('')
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
  const sheetRevision = game?.sheetRevision
  useEffect(() => {
    if (!seatId || !sheetRevision) return
    const key = ['players', seatId]
    const cached = client.getQueryData<{ sheet_revision?: string }>(key)
    if (cached && cached.sheet_revision !== sheetRevision) void client.invalidateQueries({ queryKey: key })
  }, [client, seatId, sheetRevision])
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
  const down = seat?.hp === 0
  const savePrompt = round && turn !== seatId ? 'waiting' : game.encounter.token
  const activeNpc = game.encounter.enemies.find(entry => entry.id === game.encounter.npcTurn)
  const npc = game.encounter.enemies.find(entry => entry.id === sheetId)
  function openNpc(id: string) {
    setSection('Actions')
    setSheetId(id)
    setPanel('NPC sheet')
  }
  const current = players.find(entry => entry.id === turn)?.name || activeNpc?.name || 'No active creature'
  const canAct = !waiting && !down && (!isDm || !!activeNpc)
  function openActions() {
    if (isDm && activeNpc) openNpc(activeNpc.id)
    else {
      setSection('Actions')
      setPanel('Sheet')
    }
    // The drawer may already be open and scrolled into another section.
    if (drawer.current) drawer.current.scrollTop = 0
  }
  const showingActor = isDm ? panel === 'NPC sheet' && section === 'Actions' && npc?.id === activeNpc?.id
    : panel === 'Sheet' && section === 'Actions' && !!player.data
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
        <small>{isDm ? (joinCode ? `Code ${joinCode}` : 'Host') : player.data ? `Level ${player.data.level}` : 'Player'}{!state.live && ' · Sync every 5s'}</small>
      </div>
      <div className="turn-control" aria-live="polite">
        {!round ? <span>Exploration</span> : <>
          <div className="turn-summary">
            <small>Round {round}</small>
            {isDm && activeNpc
              ? <button className="active-creature" onClick={() => openNpc(activeNpc.id)} aria-label={`Open ${current} sheet`}>{current}<FiChevronRight /></button>
              : <span>{waiting || isDm ? current : 'Your turn'}</span>}
          </div>
          {canAct && <div className="turn-budget" aria-label="Current turn">
            <b data-used={moveUsed}>Move {moveUsed ? '0/1' : '1/1'}</b>
            {actionUsed ? <b data-used="true">Action 0/1</b> :
              <button type="button" aria-controls="table-panel" title="Open actions on the active sheet"
                onClick={openActions}>Use action</button>}
          </div>}
          {!waiting && (down && !actionUsed
            ? <button className="primary" onClick={() => dismiss('')}>Saving throw</button>
            : <button className="primary" disabled={turnAction.isPending}
              onClick={() => turnAction.mutate({ type: 'next' })}>End turn</button>)}
        </>}
      </div>
      <nav aria-label="Table tools">{tools.map(tool =>
        <button key={tool.name} aria-expanded={panel === tool.name}
          onClick={() => tool.name === 'Sheet' && down ? dismiss('') : setPanel(panel === tool.name ? '' : tool.name)}>
          {tool.icon}{tool.name}
        </button>)}</nav>
    </header>
    {down && player.data && dismissed !== savePrompt &&
      <DeathSaves key={game.encounter.token} game={game} info={player.data}
        close={() => dismiss(savePrompt)}
        onRoll={(roll, revived) => {
          if (round) dismiss('waiting')
          setSaveNotice(`Rolled ${roll} · ${revived ? 'Third success! Recovered 1 HP.' : roll >= 10 ? 'Save succeeded.' : 'Save failed.'}`)
        }} />}
    {saveNotice && <div className="save-notice" role="status">{saveNotice}
      <CloseButton label="Dismiss saving throw result" onClick={() => setSaveNotice('')} />
    </div>}
    {turnAction.error && <p role="alert">{sessionError(turnAction.error, 'Could not update turn.')}</p>}
    <div className="table-body">
      <SessionMap key={game.sessionId + ':' + game.encounter.terrain?.area} game={game} selected={selected} select={select} openNpc={openNpc} />
      <aside id="table-panel" ref={drawer} className="table-drawer" hidden={!panel} data-panel={panel} aria-label={panel || 'Table tools'}>
        <header><h2>{panel}</h2><CloseButton label="Close panel" onClick={() => setPanel('')} /></header>
        {panel === 'Party' && <PartyPanel game={game} openNpc={openNpc} inspect={id => { select(id); setPanel('') }} />}
        {panel === 'Session' && <div className="table-section">
          {isDm && joinCode && <>
            {copyField('Join code', joinCode)}
            {copyField('Session ID', game.sessionId)}
            {copyStatus && <p role="status">{copyStatus}</p>}
          </>}
          <button className="exit-table" disabled={exit.isPending} onClick={() => exit.confirmExit({ sessionId: game.sessionId, role: game.viewer.role })}>{exitLabel}</button>
          {exit.error && <p role="alert">{sessionError(exit.error, 'Could not exit the session.')}</p>}
        </div>}
        {isDm && panel === 'NPC sheet' && (npc
          ? <EncounterNpcSheet key={npc.id} game={game} npc={npc} navigation={{ section, select: setSection }} />
          : <p role="status">This NPC is no longer in the encounter.</p>)}
        {isDm ? <div hidden={panel !== 'Encounter'}><EncounterPanel game={game} openNpc={openNpc} /></div> :
          <div hidden={panel !== 'Sheet'} className="player-play-display">
            {waiting && !down && <p>View only · {current}’s turn</p>}
            {down ? <button onClick={() => dismiss('')}>Death saving throws</button> : player.data ? <div className="session-sheet">
              <PlayInfo key={player.data.id} info={player.data} label="Player" game={game} navigation={{ section, select: setSection }} />
            </div>
              : player.isError ? <button onClick={() => player.refetch()}>Retry loading character</button>
              : <p role="status">Loading character…</p>}
          </div>}
        {round > 0 && canAct && !actionUsed && showingActor &&
          <div className="manual-action">
            <button type="button" disabled={turnAction.isPending}
              onClick={() => turnAction.mutate({ type: 'action' })}>Mark manual action used</button>
          </div>}
      </aside>
    </div>
  </section>
}
