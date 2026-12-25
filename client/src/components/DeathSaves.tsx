import { useEffect, useRef } from 'react'
import type { EditableInfo } from './player_info'
import type { SessionSnapshot } from '../socket'
import { playActionError, usePlayActionMutation } from '../hooks/usePlayActions'
import './CombatOptions.css'

export default function DeathSaves({ info, game, close, onRoll }: {
  info: EditableInfo
  game?: SessionSnapshot
  close: () => void
  onRoll?: (roll: number, revived: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const action = usePlayActionMutation('players', info.id)
  const rolls = info.death_saves ?? []
  const successes = rolls.filter(n => n >= 10).length
  const encounter = game?.encounter
  const inCombat = Boolean(encounter?.round)
  const failed = rolls.length >= 6 && inCombat
  const waiting = inCombat && (encounter?.turn !== info.id || encounter?.actionUsed)
  useEffect(() => {
    const element = dialog.current!
    if (element.showModal) element.showModal()
    else element.open = true
    return () => element.close?.()
  }, [])
  return <dialog ref={dialog} className="death-saves" aria-labelledby="save-title"
    onCancel={event => { event.preventDefault(); close() }}>
    <p>{info.name} · 0 HP</p>
    <h2 id="save-title">Death saving throws</h2>
    <p>Roll 10 or higher on a d20. Three successes in six attempts restore 1 HP. {inCombat && 'Rolling ends your turn. Each hit while down adds one failure.'}</p>
    <ol aria-label="Saving throws">{Array.from({length: 6}, (_, i) =>
      <li key={i} data-success={rolls[i] !== undefined ? rolls[i] >= 10 : undefined}>
        {rolls[i] === 0 ? <span aria-label="Failed save from damage">× Hit</span> : rolls[i] ? (rolls[i] >= 10 ? '✓ ' : '× ') + rolls[i] : '–'}
      </li>)}</ol>
    <strong role="status">{successes}/3 successes · {rolls.length}/6 attempts</strong>
    {failed ? <p>You remain down until combat ends.</p> : waiting ? <p>Wait for your next turn.</p>
      : <button className="button" disabled={action.isPending || action.data?.actor.current_hp === 1 || (inCombat && action.isSuccess)}
        onClick={async () => {
          try {
            const result = await action.mutateAsync({ type: 'death_save', token: encounter?.token })
            if (result.roll) onRoll?.(result.roll, result.actor.current_hp === 1)
          } catch { /* The mutation error is shown below. */ }
        }}>{rolls.length === 6 ? 'Start another set' : 'Roll saving throw · d20'}</button>}
    {action.error && <p role="alert">{playActionError(action.error)}</p>}
    <button className="button" onClick={close}>{game ? 'Return to table' : 'Back to players'}</button>
  </dialog>
}
