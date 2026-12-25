import { abilities } from './player_info';
import type { EditableInfo } from './player_info'
import { signed } from './playTools'


export default function EffectEntries({ entries }: { entries: EditableInfo['statuses'] | EditableInfo['skills'] }) {
  return entries.map(entry => (
    <article key={entry.clientId}>
      <strong>{entry.name}</strong>
      {'description' in entry && entry.description && <p>{entry.description}</p>}
      <div className="play-effect-modifiers">
        {abilities.map(ability => {
          const value = entry[`${ability}_modifier`]
          if (!value) return null
          return <span key={ability} className={value > 0 ? 'is-positive' : 'is-negative'}>
            {ability.toUpperCase()} {signed(value)}
          </span>
        })}
      </div>
    </article>
  ))
}
