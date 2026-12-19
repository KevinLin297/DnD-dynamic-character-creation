import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useNpcsQuery } from '../hooks/useNpcs'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { playActionError } from '../hooks/usePlayActions'
import TokenIcon from './TokenIcon'
import { npcLabel, temperament } from './sessionGrid'
import type { Disposition, SessionSnapshot } from '../socket'

const mobs = [{ name: 'Goblin', hp: 7 }, { name: 'Wolf', hp: 11 }, { name: 'Skeleton', hp: 13 }]

export default function EncounterPanel({ game, openNpc }: { game: SessionSnapshot; openNpc: (id: string) => void }) {
  const [source, setSource] = useState('preset')
  const npcs = useNpcsQuery(source === 'saved')
  const action = useEncounterCommand(game)
  const [disposition, setDisposition] = useState<Disposition>('enemy')
  const [mob, setMob] = useState(mobs[0])
  const [name, setName] = useState('')
  const [hp, setHp] = useState('10')
  const [npc, setNpc] = useState('')
  const encounter = game.encounter
  return <section id="encounter-panel" className="encounter-panel" aria-label="Encounter">
    <fieldset disabled={action.isPending}>
      <form className="npc-builder" onSubmit={event => {
        event.preventDefault()
        if (source === 'saved') action.mutate({ type: 'import', npcId: npc })
        else action.mutate({ type: 'spawn', disposition, ...(source === 'preset' ? mob : { name: name.trim(), hp: Number(hp) }) })
      }}>
        <label>NPC source
          <select value={source} onChange={event => setSource(event.target.value)}>
            <option value="preset">Preset</option>
            <option value="custom">Custom</option>
            <option value="saved">Saved NPC</option>
          </select>
        </label>
        {source === 'saved' ? <>
          <label>Character<select required value={npc} onChange={event => setNpc(event.target.value)}>
            <option value="">{npcs.isLoading ? 'Loading…' : 'Choose NPC'}</option>
            {npcs.data?.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select></label>
          {npcs.isError && <button type="button" onClick={() => npcs.refetch()}>Retry</button>}
          <Link to="/create-npc" target="_blank" rel="noopener noreferrer">Create saved NPC ↗</Link>
        </> : <>
          <label>Disposition
            <select value={disposition} onChange={event => setDisposition(event.target.value as Disposition)}>
              <option value="enemy">Enemy</option><option value="friendly">Friendly</option><option value="neutral">Neutral</option>
            </select>
          </label>
          {source === 'preset' ?
            <label className="npc-preset">Creature<select value={mob.name} onChange={event => setMob(mobs.find(entry => entry.name === event.target.value)!)}>
              {mobs.map(entry => <option key={entry.name} value={entry.name}>{entry.name} · {entry.hp} HP</option>)}
            </select></label> :
            <>
              <label>Name<input required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
              <label>HP<input type="number" min={1} max={500} required value={hp} onChange={event => setHp(event.target.value)} /></label>
            </>}
        </>}
        <button className="add-npc" disabled={source === 'custom' ? !name.trim() : source === 'saved' && !npc}>
          {source === 'saved' ? 'Import copy' : 'Add NPC'}
        </button>
      </form>
      {encounter.enemies.length > 0 && <section className="encounter-roster"><h3>NPCs · {encounter.enemies.length}</h3>
        <ul>{encounter.enemies.map((enemy, i) =>
          <li key={enemy.id}>
            <button disabled={!enemy.hp} data-disposition={temperament(enemy)} onClick={() => openNpc(enemy.id)}>
              <strong>{!enemy.hp && <TokenIcon icon={enemy.icon} label="" corpse />} {npcLabel(temperament(enemy), i)} · {enemy.name}</strong>
              <small>{temperament(enemy)}{enemy.id === encounter.npcTurn && ' · On turn'}</small>
              <span>{enemy.hp}/{enemy.maxHp} HP</span>
            </button>
          </li>)}</ul></section>}
      <div className="encounter-round-actions">
        {encounter.round > 0
          ? <button className="end-encounter" onClick={() => { if (window.confirm('End the encounter and remove all NPCs?')) action.mutate({ type: 'finish' }) }}>End encounter</button>
          : <button className="primary" onClick={() => action.mutate({ type: 'start' })}>Start encounter</button>}
      </div>
    </fieldset>
    {action.error && <p role="alert">{playActionError(action.error)}</p>}
  </section>
}
