import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNpcsQuery } from '../hooks/useNpcs'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { playActionError } from '../hooks/usePlayActions'
import { npcLabel } from './sessionGrid'
import type { Disposition, SessionSnapshot } from '../socket'

const mobs = [{ name: 'Goblin', hp: 7 }, { name: 'Wolf', hp: 11 }, { name: 'Skeleton', hp: 13 }]

export default function EncounterPanel({ game, openNpc }: { game: SessionSnapshot; openNpc: (id: string) => void }) {
  const npcs = useNpcsQuery()
  const action = useEncounterCommand(game)
  const [disposition, setDisposition] = useState<Disposition>('enemy')
  const [mob, setMob] = useState(mobs[0])
  const [name, setName] = useState('')
  const [hp, setHp] = useState('10')
  const [npc, setNpc] = useState('')
  const [target, setTarget] = useState('')
  const [amount, setAmount] = useState('1')
  const encounter = game.encounter
  return <section id="encounter-panel" className="encounter-panel" aria-label="Encounter">
    <fieldset disabled={action.isPending}>
      <legend>{encounter.round ? `Encounter · Round ${encounter.round}` : 'Prepare encounter'}</legend>
      <label>New mob or custom NPC
        <select value={disposition} onChange={event => setDisposition(event.target.value as Disposition)}>
          <option value="enemy">Enemy</option><option value="friendly">Friendly</option><option value="neutral">Neutral</option>
        </select>
      </label>
      <form onSubmit={event => { event.preventDefault(); action.mutate({ type: 'spawn', disposition, ...mob }) }}>
        <label>Basic mob<select value={mob.name} onChange={event => setMob(mobs.find(entry => entry.name === event.target.value)!)}>
          {mobs.map(entry => <option key={entry.name}>{entry.name}</option>)}
        </select></label><button>Add mob</button>
      </form>
      <form onSubmit={event => { event.preventDefault(); action.mutate({ type: 'spawn', disposition, name: name.trim(), hp: Number(hp) }) }}>
        <label>NPC name<input required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="number-field">HP<input type="number" min={1} max={500} required value={hp} onChange={event => setHp(event.target.value)} /></label>
        <button disabled={!name.trim()}>Create encounter NPC</button>
      </form>
      <form onSubmit={event => { event.preventDefault(); action.mutate({ type: 'import', npcId: npc }) }}>
        <label>Saved NPC<select value={npc} onChange={event => setNpc(event.target.value)}>
          <option value="">Choose NPC</option>{npcs.data?.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select></label><button disabled={!npc}>Import copy</button>
      </form>
      {npcs.isError && <button onClick={() => npcs.refetch()}>Retry loading NPCs</button>}
      <Link to="/create-npc" target="_blank" rel="noopener noreferrer">Create a saved NPC in a new tab</Link>
      {encounter.enemies.length > 0 && <section className="encounter-roster"><h3>Encounter NPCs</h3>
        <ul>{encounter.enemies.map((enemy, i) =>
          <li key={enemy.id}><button data-disposition={enemy.disposition} onClick={() => openNpc(enemy.id)}>{npcLabel(enemy.disposition, i)} - {enemy.name} ({enemy.disposition})</button><span>{enemy.hp}/{enemy.maxHp} HP</span></li>)}</ul></section>}
      {encounter.round > 0 && !encounter.turn && <>
        <form onSubmit={event => {
          event.preventDefault()
          action.mutate({ type: 'damage', targetKind: 'players', targetId: target, amount: Number(amount) })
        }}>
          <label>NPC target<select required value={target} onChange={event => setTarget(event.target.value)}>
            <option value="">Choose player</option>{encounter.players.map(entry => <option key={entry.id} value={entry.id}>{entry.name} · {entry.hp} HP</option>)}
          </select></label>
          <label className="number-field">Damage<input type="number" min={1} max={500} required value={amount} onChange={event => setAmount(event.target.value)} /></label>
          <button disabled={!target || encounter.actionUsed}>Deal damage</button>
        </form>
      </>}
      <div className="encounter-round-actions">
        {encounter.round > 0
          ? <button className="end-encounter" onClick={() => { if (window.confirm('End the encounter and remove all NPCs?')) action.mutate({ type: 'finish' }) }}>End encounter</button>
          : <button onClick={() => action.mutate({ type: 'start' })}>Begin round 1</button>}
      </div>
    </fieldset>
    {action.error && <p role="alert">{playActionError(action.error)}</p>}
  </section>
}
