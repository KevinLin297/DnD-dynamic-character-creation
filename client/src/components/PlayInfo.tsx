import { useEffect, useRef, useState } from 'react';
import { equipmentSlotLabels, itemTypeSlots, type EditableInfo, type EquipmentSlot } from './player_info';
import '../pages/Play.css';
import PlayActions from './PlayActions';
import { abilityContribution, healthState as getHealthState, signed } from './playTools';
import ModifierBreakdown from './ModifierBreakdown';
import ItemTypeIcon from './ItemTypeIcon';
import PopupModal from './popup_modal';
import { playActionError, usePlayActionMutation } from '../hooks/usePlayActions';
import { useNavigate } from 'react-router-dom';
import { FiEdit3, FiPlus } from 'react-icons/fi';

const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

function Values({ label, values }: { label: string; values: string[] }) {
  return (
    <section className="play-detail-card">
      <div className="play-detail-heading"><h3>{label}</h3></div>
      {values.length ? <div className="play-value-list">{values.map((value) => <span key={value}>{value}</span>)}</div> : <p>No {label.toLowerCase()}.</p>}
    </section>
  );
}

export default function PlayInfo({ info, label }: { info: EditableInfo; label: 'Player' | 'NPC' }) {
  const navigate = useNavigate();
  const kind = label === 'Player' ? 'players' : 'npcs';
  const equipmentMutation = usePlayActionMutation(kind, info.id);
  const [equipmentMessage, setEquipmentMessage] = useState('');
  const [equipmentPopupOpen, setEquipmentPopupOpen] = useState(false);
  const maxHp = Math.max(0, info.max_hp);
  const currentHp = Math.max(0, Math.min(info.current_hp, maxHp));
  const percent = maxHp > 0 ? (currentHp / maxHp) * 100 : 0;
  const previousHp = useRef(currentHp);
  const [takingDamage, setTakingDamage] = useState(false);
  const healthState = getHealthState(currentHp, maxHp);
  const healthLabel = healthState === 'dead' ? 'Down' : healthState === 'critical' ? 'Critical' : healthState === 'wounded' ? 'Wounded' : 'Healthy';
  const equippedItem = (slot: EquipmentSlot) => info.inventory.find((item) => String(item.id) === info.equipped_items[slot]);
  const equip = (slot: EquipmentSlot, itemId: string) => {
    const current = equippedItem(slot);
    if (current) {
      setEquipmentMessage(`${equipmentSlotLabels[slot]} already has ${current.name} equipped. Unequip it before equipping another item.`);
      setEquipmentPopupOpen(true);
      return;
    }
    if (!itemId) {
      setEquipmentMessage('Save this inventory item before equipping it.');
      setEquipmentPopupOpen(true);
      return;
    }
    equipmentMutation.mutate({ type: 'equip_item', slot, itemId }, { onError: (error) => { setEquipmentMessage(playActionError(error)); setEquipmentPopupOpen(true); } });
  };
  const openEditor = (section: 'create-story' | 'create-locations' | 'create-inventory') => {
    localStorage.setItem(kind === 'players' ? 'playerDraft' : 'npcDraft', JSON.stringify(info));
    navigate(`${kind === 'players' ? '/create' : '/create-npc'}#${section}`);
  };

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
          <dl className="play-abilities">{abilities.map((ability) => { const contribution = abilityContribution(info, ability); return <div key={ability}><dt>{ability.toUpperCase()}</dt><dd>{info[ability]}</dd><small>{signed(contribution.total)}</small><ModifierBreakdown contribution={contribution} /></div>; })}</dl>
        </section>
      </div>

      <PlayActions info={info} kind={label === 'Player' ? 'players' : 'npcs'} />

      <section className="play-details" aria-labelledby="play-details-heading">
        <div className="play-section-heading"><div><p className="play-eyebrow">Reference</p><h2 id="play-details-heading">Character Details</h2></div></div>
        <div className="play-detail-grid">
          <Values label="Classes" values={info.classes} /><Values label="Races" values={info.races} /><Values label="Titles" values={info.titles} />
          <section className="play-detail-card play-effects-detail">
            <div className="play-detail-heading"><h3>Statuses / Passives</h3></div>
            {info.statuses.length || info.skills.length ? <div className="play-effects-list">
              {info.statuses.map((status) => <article key={status.clientId}><strong>{status.name}</strong><small>Status</small><div>{abilities.filter((ability) => status[`${ability}_modifier`] !== 0).map((ability) => <span key={ability}>{ability.toUpperCase()} {signed(status[`${ability}_modifier`])}</span>)}</div></article>)}
              {info.skills.map((passive) => <article key={passive.clientId}><strong>{passive.name}</strong><small>Passive</small><p>{passive.description}</p><div>{abilities.filter((ability) => passive[`${ability}_modifier`] !== 0).map((ability) => <span key={ability}>{ability.toUpperCase()} {signed(passive[`${ability}_modifier`])}</span>)}</div></article>)}
            </div> : <p>No statuses or passives.</p>}
          </section>
        </div>
        <section className="play-panel play-equipment-panel">
          <div className="play-panel-heading"><h3>Equipped</h3></div>
          <div className="play-equipment-layout">
            <section className="play-equipment-group play-armor-group"><h4>Armor</h4><div className="play-armor-figure">{(['head', 'armor', 'feet'] as const).map((slot) => { const item = equippedItem(slot); return <article className={`equipment-slot equipment-${slot}`} key={slot}><strong>{equipmentSlotLabels[slot]}</strong>{item ? <><span><ItemTypeIcon type={item.item_type} />{item.name}</span><button disabled={equipmentMutation.isPending} type="button" onClick={() => equipmentMutation.mutate({ type: 'unequip_item', slot })}>Unequip</button></> : <span>Empty</span>}</article>; })}</div></section>
            <section className="play-equipment-group play-items-group"><h4>Items &amp; Weapons</h4><div>{(['main_hand', 'off_hand', 'accessory'] as const).map((slot) => { const item = equippedItem(slot); return <article className="equipment-slot" key={slot}><strong>{equipmentSlotLabels[slot]}</strong>{item ? <><span><ItemTypeIcon type={item.item_type} />{item.name}</span><button disabled={equipmentMutation.isPending} type="button" onClick={() => equipmentMutation.mutate({ type: 'unequip_item', slot })}>Unequip</button></> : <span>Empty</span>}</article>; })}</div></section>
          </div>
        </section>
        <section className="play-panel play-inventory-panel">
          <div className="play-panel-heading"><div><h3>Inventory</h3><p>Equipment and its effects on core abilities.</p></div><button className="play-section-edit" type="button" aria-label="Add or edit inventory items" onClick={() => openEditor('create-inventory')}><FiPlus aria-hidden="true" /></button></div>
          {info.inventory.length ? <div className="play-card-grid play-inventory-list">{info.inventory.map((item) => <article className="play-inventory-card" key={item.clientId}>
            <div className="play-inventory-identity"><ItemTypeIcon type={item.item_type} className="play-inventory-icon" /><h4>{item.name || 'Unnamed item'}</h4><span className="play-item-type">{item.item_type} ×{item.quantity}</span><p className="play-item-description">{item.description || 'No description provided.'}</p></div>
            <div className="play-inventory-details"><dl className="play-item-modifiers">{abilities.map((ability) => <div className={item[`${ability}_modifier`] === 0 ? 'is-neutral' : ''} key={ability}><dt>{ability.toUpperCase()}</dt><dd>{item[`${ability}_modifier`] >= 0 ? '+' : ''}{item[`${ability}_modifier`]}</dd></div>)}</dl><span className="play-effectiveness"><small>Effectiveness</small><strong>{item.effectiveness}</strong></span></div>
            {itemTypeSlots[item.item_type].length > 0 && <div className="play-equip-actions">{itemTypeSlots[item.item_type].map((slot) => <button disabled={equipmentMutation.isPending || info.equipped_items[slot] === String(item.id)} key={slot} type="button" onClick={() => equip(slot, String(item.id))}>{info.equipped_items[slot] === String(item.id) ? `${equipmentSlotLabels[slot]} equipped` : `Equip ${equipmentSlotLabels[slot]}`}</button>)}</div>}
          </article>)}</div> : <p>No inventory items.</p>}
        </section>
        <section className="play-panel play-background-panel"><div className="play-panel-heading"><h3>Background</h3><button className="play-section-edit" type="button" aria-label="Edit background" onClick={() => openEditor('create-story')}><FiEdit3 aria-hidden="true" /></button></div><p>{info.background || 'No background provided.'}</p></section>
        <section className="play-panel play-locations-panel">
          <div className="play-panel-heading"><h3>Locations</h3><button className="play-section-edit" type="button" aria-label="Add or edit locations" onClick={() => openEditor('create-locations')}><FiPlus aria-hidden="true" /></button></div>
          {info.locations.length ? <div className="play-card-grid play-location-list">{info.locations.map((location) => <article key={location.clientId}><div className="play-location-heading"><h4>{location.name || 'Unnamed location'}</h4><span>{location.relation || 'No relation'}</span></div><p>{location.background || 'No location background provided.'}</p></article>)}</div> : <p>No locations.</p>}
        </section>
      </section>
      <PopupModal isOpen={equipmentPopupOpen} isSuccess={false} title="Equipment slot occupied" message={equipmentMessage} onClose={() => setEquipmentPopupOpen(false)} />
    </article>
  );
}
