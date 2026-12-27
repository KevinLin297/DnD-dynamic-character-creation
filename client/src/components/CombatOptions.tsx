import { FiZap, FiSun, FiWind, FiSunrise, FiFeather, FiVolume2, FiAperture } from 'react-icons/fi'
import attacks from './attacks.json'
import { canUseAttack } from './spellAccess'
import './CombatOptions.css'

type Attack = keyof typeof attacks
const icons = { ember: FiSun, frost: FiWind, storm: FiZap, dawn: FiSunrise, briar: FiFeather, echo: FiVolume2, rift: FiAperture }

export function SpellBook({ classes, available, target, choose, selected }: {
  classes: string[]
  available: boolean
  target?: string
  choose?: (attack: Attack) => void
  selected?: Attack
}) {
  return <section className="spell-book" aria-label="Basic spells">
    <h3>Basic spells</h3>
    <p>{available ? 'Each cast spends one available slot of any level.' : choose ? 'No spell slots available.' : 'Choose a casting class and level to unlock spells.'}</p>
    <div>{(Object.keys(icons) as (keyof typeof icons)[]).map(key => {
      const Icon = icons[key]
      const spell = attacks[key]
      const unlocked = canUseAttack(key, classes)
      if (choose && !unlocked) return null
      return <article key={key}>
        <h4><Icon aria-hidden="true" /> {spell.name}</h4>
        {'classes' in spell && <strong>{!unlocked && 'Locked · '}{spell.classes.join(' or ')}</strong>}
        <p>{spell.description}</p>
        <strong>{spell.damage} · 1–{spell.die} HP · {spell.reach} ft</strong>
        <p>Target · {target || 'One other creature'}</p>
        {choose && <button type="button" disabled={!available} aria-pressed={selected === key}
          onClick={() => choose(key)}>{selected === key ? 'Selected' : 'Select'} {spell.name}</button>}
      </article>
    })}</div>
  </section>
}

export function AttackPicker({ classes, attack, choose, distance, slot }: {
  classes: string[]
  attack: Attack
  choose: (attack: Attack) => void
  distance?: number
  slot?: string
}) {
  const profile = attacks[attack]
  return <div className="attack-profile">
    <label>Attack or spell
      <select value={attack} onChange={e => choose(e.target.value as Attack)}>
        {(Object.keys(attacks) as Attack[]).filter(key => canUseAttack(key, classes)).map(key =>
          <option key={key} disabled={'spell' in attacks[key] && !slot} value={key}>{attacks[key].name}</option>)}
      </select>
    </label>
    <output aria-live="polite">
      {profile.damage} · 1d{profile.die} (1–{profile.die} HP) · Reach {profile.reach} ft
      {distance !== undefined && <span>{Number.isFinite(distance) ? `Target ${distance} ft away` : 'Unplaced target'}
        {distance > profile.reach && ' · Out of range'}</span>}
      {'spell' in profile && <span>{slot ? `Costs 1 level ${slot} slot` : 'No slots left'}</span>}
    </output>
  </div>
}
