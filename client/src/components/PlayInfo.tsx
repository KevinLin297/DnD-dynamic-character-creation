import { useEffect, useRef, useState } from 'react';
import type { EditableInfo } from './player_info';
import '../pages/Play.css';
import PlayActions from './PlayActions';
import { abilityModifier, healthState as getHealthState, signed } from './playTools';

const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

function Values({ label, values }: { label: string; values: string[] }) {
  return (
    <section className="play-detail-card">
      <div className="play-detail-heading"><h3>{label}</h3><span>{values.length}</span></div>
      {values.length ? <div className="play-value-list">{values.map((value) => <span key={value}>{value}</span>)}</div> : <p>No {label.toLowerCase()}.</p>}
    </section>
  );
}

export default function PlayInfo({ info, label }: { info: EditableInfo; label: 'Player' | 'NPC' }) {
  const maxHp = Math.max(0, info.max_hp);
  const currentHp = Math.max(0, Math.min(info.current_hp, maxHp));
  const percent = maxHp > 0 ? (currentHp / maxHp) * 100 : 0;
  const previousHp = useRef(currentHp);
  const [takingDamage, setTakingDamage] = useState(false);
  const healthState = getHealthState(currentHp, maxHp);
  const healthLabel = healthState === 'dead' ? 'Down' : healthState === 'critical' ? 'Critical' : healthState === 'wounded' ? 'Wounded' : 'Healthy';

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (currentHp < previousHp.current) {
      setTakingDamage(true);
      timer = setTimeout(() => setTakingDamage(false), 900);
    } else {
      setTakingDamage(false);
    }
    previousHp.current = currentHp;
    return () => { if (timer) clearTimeout(timer); };
  }, [currentHp]);

  return (
    <article className="play-sheet">
      <header className="play-header">
        <div className="play-portrait-column">
          {info.image_url ? <img src={info.image_url} alt={`${info.name || label} portrait`} /> : <div className="play-no-image">No portrait</div>}
        </div>
        <div className="play-summary">
          <section className="play-identity-panel">
            <p className="play-eyebrow">{label}</p>
            <h2>{info.name || `Unnamed ${label}`}</h2>
            <p className="play-level"><strong>Level:</strong><span>{info.level}</span></p>
          </section>
          <section className="play-metadata" aria-label={`${label} details`}>
            {'type' in info && <p><strong>Type:</strong> {info.type || 'Not provided'}</p>}
            <p><strong>Gender:</strong> {info.gender || 'Not provided'}</p>
            <p><strong>Alignment:</strong> {info.alignment || 'Not provided'}</p>
          </section>
          <section className="play-portrait-description">
            <h3>Physical Description</h3>
            <p>{info.physical_description || 'No physical description provided.'}</p>
          </section>
        </div>
      </header>

      <div className="play-core-row">
        <section className={`play-panel play-hp-panel health-${healthState}${takingDamage ? ' is-taking-damage' : ''}`}>
          <div className="play-compact-heading">
            <div><h3>Hit Points</h3></div>
            <span className="health-indicator" role="status"><i aria-hidden="true" />{healthLabel}</span>
          </div>
          <div className="hp-compact-value"><strong>{currentHp}</strong><span>/ {maxHp} HP</span></div>
          <div className="hp-bar" role="progressbar" aria-label="Current hit points" aria-valuemin={0} aria-valuemax={Math.max(1, maxHp)} aria-valuenow={currentHp} aria-valuetext={`${currentHp} of ${maxHp} hit points, ${healthLabel.toLowerCase()}`}>
            <span style={{ width: `${percent}%` }} />
          </div>
          {takingDamage && <p className="damage-indicator" role="status">Damage taken</p>}
          {healthState === 'dead' && <p className="health-warning">At 0 HP — begin death saving throws.</p>}
          {healthState === 'critical' && <p className="health-warning">Low health — healing is strongly recommended.</p>}
        </section>

        <section className="play-panel play-ability-panel">
          <div className="play-compact-heading"><div><p className="play-eyebrow">Core stats</p><h3>Ability Scores</h3></div></div>
          <dl className="play-abilities">{abilities.map((ability) => <div key={ability}><dt>{ability.toUpperCase()}</dt><dd>{info[ability]}</dd><small>{signed(abilityModifier(info[ability]))}</small></div>)}</dl>
        </section>
      </div>

      <PlayActions info={info} kind={label === 'Player' ? 'players' : 'npcs'} />

      <section className="play-details" aria-labelledby="play-details-heading">
        <div className="play-section-heading"><div><p className="play-eyebrow">Reference</p><h2 id="play-details-heading">Character Details</h2></div></div>
        <div className="play-detail-grid">
        <Values label="Classes" values={info.classes} /><Values label="Races" values={info.races} />
        <Values label="Titles" values={info.titles} /><Values label="Statuses" values={info.statuses} />
        </div>
        <section className="play-panel play-background-panel"><div className="play-panel-heading"><h3>Background</h3><span>Story</span></div><p>{info.background || 'No background provided.'}</p></section>
        <section className="play-panel play-locations-panel">
          <div className="play-panel-heading"><h3>Locations</h3><span>{info.locations.length} saved</span></div>
          {info.locations.length ? <div className="play-card-grid play-location-list">{info.locations.map((location) => <article key={location.clientId}><div className="play-location-heading"><h4>{location.name || 'Unnamed location'}</h4><span>{location.relation || 'No relation'}</span></div><p>{location.background || 'No location background provided.'}</p></article>)}</div> : <p>No locations.</p>}
        </section>
        <section className="play-panel play-inventory-panel">
          <div className="play-panel-heading"><div><h3>Inventory</h3><p>Equipment and its effects on core abilities.</p></div><span>{info.inventory.length} items</span></div>
          {info.inventory.length ? <div className="play-card-grid play-inventory-list">{info.inventory.map((item) => <article className="play-inventory-card" key={item.clientId}><div className="play-inventory-card-heading"><span className="play-item-type"><i className="play-item-type-marker" aria-hidden="true" />{item.item_type || 'Uncategorized'}</span><span className="play-effectiveness"><small>Effect</small><strong>{item.effectiveness}</strong></span></div><h4>{item.name || 'Unnamed item'}</h4><dl className="play-item-modifiers">{abilities.map((ability) => <div className={item[`${ability}_modifier`] === 0 ? 'is-neutral' : ''} key={ability}><dt>{ability.toUpperCase()}</dt><dd>{item[`${ability}_modifier`] >= 0 ? '+' : ''}{item[`${ability}_modifier`]}</dd></div>)}</dl></article>)}</div> : <p>No inventory items.</p>}
        </section>
      </section>
    </article>
  );
}
