import type { EditableInfo } from './player_info';
import { spellLevels } from './player_info';
import '../pages/Play.css';

const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

function Values({ label, values }: { label: string; values: string[] }) {
  return <section><h3>{label}</h3><p>{values.length ? values.join(', ') : `No ${label.toLowerCase()}.`}</p></section>;
}

export default function PlayInfo({ info, label }: { info: EditableInfo; label: 'Player' | 'NPC' }) {
  const percent = info.max_hp > 0 ? Math.max(0, Math.min(100, (info.current_hp / info.max_hp) * 100)) : 0;
  return (
    <article className="play-sheet">
      <header className="play-header">
        <div>{info.image_url ? <img src={info.image_url} alt={`${info.name || label} portrait`} /> : <div className="play-no-image">No portrait</div>}</div>
        <div>
          <p className="play-eyebrow">{label}</p>
          <h2>{info.name || `Unnamed ${label}`}</h2>
          {'type' in info && <p><strong>Type:</strong> {info.type}</p>}
          <p><strong>Level:</strong> {info.level}</p>
          <p><strong>Gender:</strong> {info.gender || 'Not provided'}</p>
          <p><strong>Alignment:</strong> {info.alignment || 'Not provided'}</p>
        </div>
      </header>

      <section className="play-panel">
        <h3>Hit Points</h3>
        <div className="hp-bar" role="progressbar" aria-label="Current hit points" aria-valuemin={0} aria-valuemax={Math.max(1, info.max_hp)} aria-valuenow={Math.min(info.current_hp, info.max_hp)} aria-valuetext={`${info.current_hp} of ${info.max_hp} hit points`}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <p>{info.current_hp} / {info.max_hp} HP</p>
      </section>

      <section className="play-panel"><h3>Ability Scores</h3><dl className="play-abilities">{abilities.map((ability) => <div key={ability}><dt>{ability.toUpperCase()}</dt><dd>{info[ability]}</dd></div>)}</dl></section>
      <section className="play-panel"><h3>Spell Slots</h3><div className="spell-indicators">{spellLevels.map((level) => <div key={level}><strong>Level {level}</strong><div aria-label={`Level ${level}: ${info.spell_slots[level]} spell slots`}>{info.spell_slots[level] === 0 ? <span className="empty-slot">0</span> : Array.from({ length: info.spell_slots[level] }, (_, index) => <span className="spell-slot" key={index} aria-hidden="true" />)}</div></div>)}</div></section>

      <div className="play-grid">
        <Values label="Classes" values={info.classes} /><Values label="Races" values={info.races} />
        <Values label="Titles" values={info.titles} /><Values label="Statuses" values={info.statuses} />
      </div>
      <section className="play-panel"><h3>Physical Description</h3><p>{info.physical_description || 'No physical description provided.'}</p></section>
      <section className="play-panel"><h3>Background</h3><p>{info.background || 'No background provided.'}</p></section>
      <section className="play-panel"><h3>Locations</h3>{info.locations.length ? <div className="play-card-grid">{info.locations.map((location) => <article key={location.clientId}><h4>{location.name}</h4><p><strong>Relation:</strong> {location.relation}</p><p>{location.background}</p></article>)}</div> : <p>No locations.</p>}</section>
      <section className="play-panel"><h3>Inventory</h3>{info.inventory.length ? <div className="play-card-grid">{info.inventory.map((item) => <article key={item.clientId}><h4>{item.name}</h4><p><strong>Type:</strong> {item.item_type}</p><p><strong>Effectiveness:</strong> {item.effectiveness}</p><p>{abilities.map((ability) => `${ability.toUpperCase()} ${item[`${ability}_modifier`] >= 0 ? '+' : ''}${item[`${ability}_modifier`]}`).join(' · ')}</p></article>)}</div> : <p>No inventory items.</p>}</section>
    </article>
  );
}
