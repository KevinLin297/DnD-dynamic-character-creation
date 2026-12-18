import { abilities } from '../components/player_info';
import { useState } from 'react'
import { useNpcQuery } from '../hooks/useNpcs'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { sessionError } from '../hooks/sessionError'
import type { Disposition, EncounterNpc, SessionSnapshot } from '../socket'
import { abilityContribution, DIE_SIZES, rollDie, signed } from '../components/playTools'
import { coordinate, mapTokens, npcLabel } from './sessionGrid'
import EffectEntries from '../components/EffectEntries'
import TokenIcon from './TokenIcon'


export default function EncounterNpcSheet({ game, npc }: { game: SessionSnapshot; npc: EncounterNpc }) {
  const saved = useNpcQuery(game.viewer.role === 'dm' ? npc.sourceNpcId ?? '' : '')
  const command = useEncounterCommand(game)
  const [amount, setAmount] = useState('1')
  const [target, setTarget] = useState('')
  const [roll, setRoll] = useState('')
  if (game.viewer.role !== 'dm') return null
  const { enemies, turn, round, actionUsed } = game.encounter
  const info = saved.data
  const label = npcLabel(npc.disposition, enemies.findIndex(entry => entry.id === npc.id))
  const tokens = mapTokens(game)
  const victim = tokens.find(entry => entry.id === target)
  const waiting = round > 0 && turn !== null
  const blocked = command.isPending || waiting || actionUsed
  const points = Number(amount)
  const valid = Number.isInteger(points) && points >= 1 && points <= 500

  return <div className="player-play-display">
    <article className="play-sheet npc-sheet">
      <header className="play-header">
        <div className="play-portrait-column">
          {info?.image_url ? <img src={info.image_url} alt={npc.name} /> :
            <div className="play-no-image" data-disposition={npc.disposition}><TokenIcon icon={npc.icon} label={label} /></div>}
        </div>
        <div className="play-summary">
          <section className="play-identity-panel">
            <p className="play-eyebrow">{label} · {npc.cell == null ? 'Unplaced' : coordinate(npc.cell)}</p>
            <div className="play-name-row"><h2>{npc.name}</h2>{info && <p>Level {info.level}</p>}</div>
          </section>
          <label>Disposition <select value={npc.disposition} disabled={command.isPending}
            onChange={e => command.mutate({ type: 'disposition', targetId: npc.id, disposition: e.target.value as Disposition })}>
            <option value="friendly">Friendly</option><option value="neutral">Neutral</option><option value="enemy">Enemy</option>
          </select></label>
          <section className="play-portrait-description">
            <h3>Physical Description</h3>
            <p>{info?.physical_description || 'No description available.'}</p>
          </section>
        </div>
      </header>
      {saved.isLoading && <p role="status">Loading NPC details…</p>}
      {saved.isError && <p role="alert">Saved NPC unavailable. <button onClick={() => saved.refetch()}>Retry</button></p>}
      <div className="play-core-row">
        <section className="play-tool-card">
          <h4>Encounter HP</h4>
          <div className="hp-compact-value"><strong>{npc.hp}</strong><span>/ {npc.maxHp} HP</span></div>
          <div className="hp-bar"><span style={{ width: `${100 * npc.hp / Math.max(1, npc.maxHp)}%` }} /></div>
        </section>
        <section className="play-tool-card">
          <h4>NPC actions</h4>
          <form onSubmit={event => {
            event.preventDefault()
            if (!victim || blocked || !valid) return
            command.mutate({ type: 'damage', amount: points, targetId: victim.id, targetKind: victim.npc ? 'npcs' : 'players' })
          }}>
            <label>Amount<input type="number" min={1} max={500} required value={amount} onChange={e => setAmount(e.target.value)} /></label>
            <label>Damage target<select value={victim?.id ?? ''} onChange={e => setTarget(e.target.value)}>
              <option value="">Choose target</option>
              {tokens.map(t => <option key={t.id} value={t.id}>{t.label} · {t.name} ({t.disposition})</option>)}
            </select></label>
            <div className="npc-buttons">
              <button disabled={blocked || !valid || !victim}>{victim?.id === npc.id ? 'Take damage' : 'Deal damage'}</button>
              <button type="button" disabled={blocked || !valid || npc.hp >= npc.maxHp}
                onClick={() => command.mutate({ type: 'heal_npc', targetId: npc.id, amount: points })}>Heal this NPC</button>
            </div>
          </form>
          {waiting ? <p>Wait for the DM turn.</p> : actionUsed && <p>DM action used.</p>}
        </section>
      </div>
      {command.error && <p role="alert">{sessionError(command.error, 'Could not update NPC.')}</p>}
      <section className="play-tool-card">
        <h4>{info ? 'Ability checks and dice' : 'Dice'}</h4>
        {info && <div className="npc-checks">{abilities.map(ability => {
          const modifier = abilityContribution(info, ability).total
          return <button key={ability} onClick={() => {
            const die = rollDie(20)
            setRoll(`${ability.toUpperCase()} · ${die} ${signed(modifier)} = ${die + modifier}`)
          }}>{ability.toUpperCase()} {info[ability]} <small>{signed(modifier)}</small></button>
        })}</div>}
        <div className="npc-buttons">{DIE_SIZES.map(sides => <button key={sides}
          onClick={() => setRoll(`d${sides} · ${rollDie(sides)}`)}>d{sides}</button>)}</div>
        <output aria-live="polite">{roll}</output>
      </section>
      {info && <>
        <p className="play-tool-note">Reference from {info.name}. Changes to encounter HP and disposition stay in this session.</p>
        <div className="play-effects-layout">
          <section className="play-tool-card play-effect-card">
            <h4>Statuses</h4>
            {info.statuses.length ? <div className="play-status-list"><EffectEntries entries={info.statuses} /></div> : 'No active statuses.'}
          </section>
          <section className="play-tool-card play-effect-card">
            <h4>Passives</h4>
            {info.skills.length ? <div className="play-skill-actions"><EffectEntries entries={info.skills} /></div> : 'No passives added.'}
          </section>
        </div>
        <section className="play-tool-card">
          <h4>Inventory</h4>
          {info.inventory.length ? info.inventory.map(item => <p key={item.clientId}>
            {item.name} ×{item.quantity} {Object.values(info.equipped_items).includes(item.id) && '(equipped)'}
          </p>) : 'No items.'}
        </section>
        <section className="play-tool-card"><h4>Background</h4>{info.background || 'No background provided.'}</section>
      </>}
    </article>
  </div>
}
