import attacks from '../components/attacks.json'
import { AttackPicker, SpellBook } from '../components/CombatOptions'
import { useAttack } from '../hooks/useAttack'
import { abilities } from '../components/player_info';
import { useState } from 'react'
import { useNpcQuery } from '../hooks/useNpcs'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { sessionError } from '../hooks/sessionError'
import type { Disposition, EncounterNpc, SessionSnapshot } from '../socket'
import { abilityContribution, boundedLog, rollDie, signed } from '../components/playTools'
import SheetNavigation from '../components/SheetNavigation'
import { playSections, type PlaySection } from '../components/playSections'
import { canTarget, coordinate, mapTokens, npcLabel } from './sessionGrid'
import EffectEntries from '../components/EffectEntries'
import TokenIcon from './TokenIcon'


type Props = {
  game: SessionSnapshot
  npc: EncounterNpc
  navigation?: { section: PlaySection; select: (section: PlaySection) => void }
}

export default function EncounterNpcSheet({ game, npc, navigation }: Props) {
  const [localSection, selectSection] = useState<PlaySection>('Actions')
  const saved = useNpcQuery(game.viewer.role === 'dm' ? npc.sourceNpcId ?? '' : '')
  const command = useEncounterCommand(game)
  const [amount, setAmount] = useState('1')
  const [target, setTarget] = useState('')
  const { picker, fields, damageDie, unavailable } = useAttack(game, npc.id, target, npc.classes ?? [], npc.slots)
  const [log, setLog] = useState<string[]>([])
  const record = (message: string) => setLog(previous => boundedLog(previous, message))
  if (game.viewer.role !== 'dm') return null
  if (!npc.hp) return <p className="target-summary" data-disposition="corpse"><TokenIcon corpse icon={npc.icon} label="" /> {npc.name} · Corpse</p>
  const { enemies, npcTurn, round, actionUsed } = game.encounter
  const info = saved.data
  const label = npcLabel(npc.disposition, enemies.findIndex(entry => entry.id === npc.id))
  const tokens = mapTokens(game)
  const section = info ? navigation?.section ?? localSection : 'Actions'
  const targets = tokens.filter(entry => canTarget(game, npc.id, entry))
  const victim = targets.find(entry => entry.id === target)
  const waiting = round > 0 && npcTurn !== npc.id
  const blocked = command.isPending || waiting || actionUsed
  const points = Number(amount)
  const valid = Number.isInteger(points) && points >= 1 && points <= 500

  return <div className="player-play-display">
    <article className="play-sheet npc-sheet" data-disposition={npc.disposition}>
      <header className="npc-identity">
        <div className="npc-portrait">
          {info?.image_url ? <img src={info.image_url} alt={npc.name} /> :
            <div className="play-no-image" data-disposition={npc.disposition}><TokenIcon icon={npc.icon} label={label} /></div>}
        </div>
        <div className="npc-summary">
          <section className="play-identity-panel">
            <p className="play-eyebrow">{label} · {npc.cell == null ? 'Unplaced' : coordinate(npc.cell)}</p>
            <div className="play-name-row"><h2>{npc.name}</h2>{info && <p>Level {info.level}</p>}</div>
          </section>
          <label className="npc-disposition">Disposition <select value={npc.disposition} disabled={command.isPending}
            onChange={e => command.mutate({ type: 'disposition', targetId: npc.id, disposition: e.target.value as Disposition })}>
            <option value="friendly">Friendly</option><option value="neutral">Neutral</option><option value="enemy">Enemy</option>
          </select></label>
        </div>
      </header>
      {saved.isLoading && <p role="status">Loading NPC details...</p>}
      {saved.isError && <p role="alert">Saved NPC unavailable. <button onClick={() => saved.refetch()}>Retry</button></p>}
      {info && <SheetNavigation label="NPC sheet sections" sections={playSections} active={section} select={navigation?.select ?? selectSection} />}
      {command.error && <p role="alert">{sessionError(command.error, 'Could not update NPC.')}</p>}
      <output className="npc-result" aria-live="polite">{log[0]}</output>
      <div className="npc-combat" hidden={section !== 'Actions'}>
        <section className="play-tool-card npc-attack">
          <h4>Attack</h4>
          <form className="attack-form" onSubmit={event => {
            event.preventDefault()
            if (!victim || blocked || unavailable) return
            command.mutate({ type: 'damage', actorId: npc.id, ...fields, targetId: victim.id, targetKind: victim.npc ? 'npcs' : 'players' }, {
              onSuccess: result => record(victim.hp === 0 ? victim.name + " · One failed death save" : `${attacks[picker.attack].name} · d${damageDie} rolled ${result} · ${victim.name} took ${result} ${attacks[picker.attack].damage.toLowerCase()} damage.`),
            })
          }}>
            <AttackPicker {...picker} />
            <label>Damage target<select className="damage-target" data-disposition={victim?.disposition} value={victim?.id ?? ''} onChange={e => setTarget(e.target.value)}>
              <option value="">Choose target</option>
              {targets.map(t => <option key={t.id} value={t.id}>{t.label} · {t.name} ({t.hp ? t.disposition : "down · +1 failure"})</option>)}
            </select></label>
            <button className="attack-submit" disabled={blocked || !victim || unavailable}>
              {victim?.hp === 0 ? 'Hit downed player · +1 failure' : `Roll ${attacks[picker.attack].name} · 1d${damageDie} and deal damage`}
            </button>
          </form>
          {waiting ? <p>Wait for this NPC’s turn.</p> : actionUsed && <p>NPC action used.</p>}
        </section>
        <section className="play-tool-card npc-health">
          <h4>Hit points</h4>
          <div className="hp-compact-value"><strong>{npc.hp}</strong><span>/ {npc.maxHp} HP</span></div>
          <div className="hp-bar" role="meter" aria-label="NPC hit points" aria-valuemin={0} aria-valuemax={npc.maxHp} aria-valuenow={npc.hp}><span style={{ width: `${100 * npc.hp / Math.max(1, npc.maxHp)}%` }} /></div>
          {npc.hp < npc.maxHp && <div className="npc-buttons">
            <label>Healing<input type="number" min={1} max={500} required value={amount} onChange={e => setAmount(e.target.value)} /></label>
            <button type="button" disabled={blocked || !valid || npc.hp >= npc.maxHp}
              onClick={() => command.mutate({ type: 'heal_npc', targetId: npc.id, amount: points })}>Heal this NPC</button>
          </div>}
        </section>
      </div>
      <div hidden={section !== 'Actions' || !picker.slot}>
      {picker.slot && <SpellBook classes={picker.classes} available={Boolean(picker.slot)} choose={picker.choose} selected={picker.attack} target={victim?.name} />}
      {npc.slots && Object.values(npc.slots).some(Boolean) && <section className="play-tool-card play-spell-actions">
        <h4>Remaining spell slots</h4>
        <div>{Object.entries(npc.slots).filter(([, count]) => count > 0).map(([level, count]) =>
          <article key={level}><strong>Level {level}</strong><span>{count} available</span></article>)}</div>
      </section>}
      </div>
      {info && <section hidden={section !== 'Checks & log'} className="play-tool-card">
        <h4>Ability checks</h4>
        <div className="npc-checks">{abilities.map(ability => {
          const modifier = abilityContribution(info, ability).total
          return <button key={ability} onClick={() => {
            const die = rollDie(20)
            record(`${ability.toUpperCase()} · ${die} ${signed(modifier)} = ${die + modifier}`)
          }}>{ability.toUpperCase()} {info[ability]} <small>{signed(modifier)}</small></button>
        })}</div>
        <details className="npc-history">
          <summary>Recent rolls ({log.length})</summary>
          <ol>{log.map((message, i) => <li key={log.length - i}>{message}</li>)}</ol>
        </details>
      </section>}
      {info && <>
        <div hidden={section !== 'Effects'} className="play-effects-layout">
          <section className="play-tool-card play-effect-card">
            <h4>Statuses</h4>
            {info.statuses.length ? <div className="play-status-list"><EffectEntries entries={info.statuses} /></div> : 'No active statuses.'}
          </section>
          <section className="play-tool-card play-effect-card">
            <h4>Passives</h4>
            {info.skills.length ? <div className="play-skill-actions"><EffectEntries entries={info.skills} /></div> : 'No passives added.'}
          </section>
        </div>
        <section hidden={section !== 'Gear'} className="play-tool-card">
          <h4>Inventory</h4>
          {info.inventory.length ? info.inventory.map(item => <p key={item.clientId}>
            {item.name} ×{item.quantity} {Object.values(info.equipped_items).includes(item.id) && '(equipped)'}
          </p>) : 'No items.'}
        </section>
        <section hidden={section !== 'Story'} className="play-tool-card npc-story">
          {info.physical_description && <><h4>Description</h4><p>{info.physical_description}</p></>}
          <h4>Background</h4><p>{info.background || 'No background provided.'}</p>
        </section>
      </>}
    </article>
  </div>
}
