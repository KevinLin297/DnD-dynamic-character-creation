import SheetNavigation from './SheetNavigation';
import { abilities } from './player_info';
import { useEffect, useRef, useState } from 'react';
import { equipmentSlotLabels, itemTypeSlots, type EditableInfo, type EquipmentSlot, type InventoryItem } from './player_info';
import '../pages/Play.css';
import PlayActions from './PlayActions';
import { playSections, type PlaySection } from './playSections';
import type { SessionSnapshot } from '../socket';
import { healthState as getHealthState, sortInventoryByType } from './playTools';
import ItemTypeIcon from './ItemTypeIcon';
import PopupModal from './popup_modal';
import { playActionError, usePlayActionMutation } from '../hooks/usePlayActions';
import { FiEdit3, FiPlus } from 'react-icons/fi';
import SheetSectionEditorModal, { type SheetEditorSection } from './SheetSectionEditorModal';
import { useSaveCharacter } from '../hooks/useSaveCharacter';


function Values({ label, values }: { label: string; values: string[] }) {
  return (
    <section className="play-detail-card">
      <div className="play-detail-heading"><h3>{label}</h3></div>
      {values.length ? <div className="play-value-list">{values.map((value) => <span key={value}>{value}</span>)}</div> : <p>No {label.toLowerCase()}.</p>}
    </section>
  );
}

type Props = {
  info: EditableInfo;
  label: 'Player' | 'NPC';
  game?: SessionSnapshot;
  navigation?: { section: PlaySection; select: (section: PlaySection) => void };
};

export default function PlayInfo({ info, label, game, navigation }: Props) {
  const [localSection, setLocalSection] = useState<PlaySection>('Actions');
  const section = navigation?.section ?? localSection;
  const setSection = navigation?.select ?? setLocalSection;
  const waiting = Boolean(game?.encounter.round && game.encounter.turn !== game.viewer.characterId);
  const kind = label === 'Player' ? 'players' : 'npcs';
  const equipmentMutation = usePlayActionMutation(kind, info.id);
  const saveMutation = useSaveCharacter(kind);
  const [equipmentMessage, setEquipmentMessage] = useState('');
  const [equipmentPopupOpen, setEquipmentPopupOpen] = useState(false);
  const [editorSection, setEditorSection] = useState<SheetEditorSection | null>(null);
  const [savePopup, setSavePopup] = useState<{ open: boolean; success: boolean; message: string }>({ open: false, success: true, message: '' });
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);
  const maxHp = Math.max(0, info.max_hp);
  const currentHp = Math.max(0, Math.min(info.current_hp, maxHp));
  const percent = maxHp > 0 ? (currentHp / maxHp) * 100 : 0;
  const previousHp = useRef(currentHp);
  const [takingDamage, setTakingDamage] = useState(false);
  const healthState = getHealthState(currentHp, maxHp);
  const healthLabel = healthState === 'dead' ? 'Down' : healthState === 'critical' ? 'Critical' : healthState === 'wounded' ? 'Wounded' : 'Healthy';
  const sortedInventory = sortInventoryByType(info.inventory);
  const equippedItem = (slot: EquipmentSlot) => info.inventory.find((item) => String(item.id) === info.equipped_items[slot]);
  const equip = (slot: EquipmentSlot, itemId: string) => {
    if (!itemId) {
      setEquipmentMessage('Save this inventory item before equipping it.');
      setEquipmentPopupOpen(true);
      return;
    }
    equipmentMutation.mutate(
      { type: 'equip_item', slot, itemId },
      { onError: (error) => { setEquipmentMessage(playActionError(error)); setEquipmentPopupOpen(true); } },
    );
  };
  const savePending = saveMutation.isPending;
  const saveSheet = async () => {
    try {
      await saveMutation.mutateAsync({ info });
      setSavePopup({ open: true, success: true, message: `${label} saved successfully.` });
    } catch (error) {
      setSavePopup({ open: true, success: false, message: playActionError(error) });
    }
  };
  const deleteInventoryItem = async () => {
    if (!itemToDelete) return;
    const deletedItemName = itemToDelete.name || 'Item';
    const deletedItemId = String(itemToDelete.id);
    const updatedInfo: EditableInfo = {
      ...info,
      inventory: info.inventory.filter((item) => item.clientId !== itemToDelete.clientId),
      equipped_items: Object.fromEntries(
        Object.entries(info.equipped_items).map(([slot, itemId]) => [slot, itemId === deletedItemId ? null : itemId]),
      ) as EditableInfo['equipped_items'],
    };

    try {
      await saveMutation.mutateAsync({ info: updatedInfo, section: 'inventory' });
      setItemToDelete(null);
      setSavePopup({ open: true, success: true, message: `${deletedItemName} was removed from the inventory and deleted.` });
    } catch (error) {
      setItemToDelete(null);
      setSavePopup({ open: true, success: false, message: playActionError(error) });
    }
  };
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (label === 'NPC' && currentHp < previousHp.current) {
      setTakingDamage(true);
      timer = setTimeout(() => setTakingDamage(false), 900);
    } else {
      setTakingDamage(false);
    }
    previousHp.current = currentHp;
    return () => { if (timer) clearTimeout(timer); };
  }, [currentHp, label]);

  return (
    <article className="play-sheet">
      <header className="play-header" hidden={Boolean(game) && section !== 'Story'}>
        {info.image_url && <div className="play-portrait-column">
          <img src={info.image_url} alt={`${info.name || label} portrait`} />
        </div>}
        <div className="play-summary">
          <section className="play-identity-panel">
            <div className="play-name-row"><h2>{info.name || `Unnamed ${label}`}</h2><p className="play-level">Level {info.level}</p></div>
          </section>
        </div>
        {!game && <div className="play-save-actions"><button className="button" type="button" disabled={savePending || equipmentMutation.isPending} onClick={saveSheet}>{savePending ? `Saving ${label}…` : `Save ${label}`}</button></div>}
      </header>

      <div className="play-core-row">
        {label === 'NPC' && <section className={`play-panel play-hp-panel health-${healthState}${takingDamage ? ' is-taking-damage' : ''}`}>
          <div className="play-compact-heading">
            <div><h3>Hit Points</h3></div>
            {healthState !== 'healthy' && <span className="health-indicator" role="status"><i aria-hidden="true" />{healthLabel}</span>}
          </div>
          <div className="hp-compact-value"><strong>{currentHp}</strong><span>/ {maxHp} HP</span></div>
          <div className="hp-bar" role="progressbar" aria-label="Current hit points" aria-valuemin={0} aria-valuemax={Math.max(1, maxHp)} aria-valuenow={currentHp} aria-valuetext={`${currentHp} of ${maxHp} hit points, ${healthLabel.toLowerCase()}`}>
            <span style={{ width: `${percent}%` }} />
          </div>
          {takingDamage && <p className="damage-indicator" role="status">Damage taken</p>}
          {healthState === 'dead' && <p className="health-warning">At 0 HP — begin death saving throws.</p>}
          {healthState === 'critical' && <p className="health-warning">Low health — healing is strongly recommended.</p>}
        </section>}

        <section className="play-panel play-ability-panel" aria-label="Ability Scores">
          <dl className="play-abilities">{abilities.map((ability) => <div key={ability}><dt>{ability.toUpperCase()}</dt><dd>{info[ability]}</dd></div>)}</dl>
        </section>
      </div>

      <SheetNavigation label="Sheet sections" sections={playSections} active={section} select={setSection} />
      <fieldset className="sheet-content" disabled={waiting} aria-label={section}>
      <PlayActions info={info} kind={kind} game={game} section={section} />

      <section className="play-details" hidden={section !== 'Story'} aria-label="Character details">
        <section className="play-metadata" aria-label={`${label} details`}>
          {'type' in info && <p><strong>Type:</strong> {info.type}</p>}
          <p><strong>Gender:</strong> {info.gender || 'Not provided'}</p>
          <p><strong>Alignment:</strong> {info.alignment || 'Not provided'}</p>
        </section>
        {info.physical_description && <section className="play-portrait-description">
          <h3>Physical Description</h3><p>{info.physical_description}</p>
        </section>}
        <div className="play-detail-grid">
          <Values label="Classes" values={info.classes} /><Values label="Races" values={info.races} /><Values label="Titles" values={info.titles} />
        </div>
      </section>
      <section hidden={section !== 'Gear'} aria-label="Gear">
        <section className="play-panel play-equipment-panel">
          <div className="play-panel-heading"><h3>Equipped</h3></div>
          <div className="play-equipment-layout">
            <section className="play-equipment-group play-armor-group"><h4>Armor Slots</h4><div className="play-armor-figure">{(['head', 'chestplate', 'gauntlets', 'leggings', 'feet'] as const).map((slot) => { const item = equippedItem(slot); return <article className={`equipment-slot equipment-${slot}`} key={slot}><strong>{equipmentSlotLabels[slot]}</strong>{item ? <><span><ItemTypeIcon type={item.item_type} />{item.name}</span><button disabled={equipmentMutation.isPending} type="button" onClick={() => equipmentMutation.mutate({ type: 'unequip_item', slot })}>Unequip</button></> : <span>Empty</span>}</article>; })}</div></section>
            <section className="play-equipment-group play-items-group"><h4>Items &amp; Weapons</h4><div>{(['main_hand', 'off_hand', 'accessory'] as const).map((slot) => { const item = equippedItem(slot); return <article className="equipment-slot" key={slot}><strong>{equipmentSlotLabels[slot]}</strong>{item ? <><span><ItemTypeIcon type={item.item_type} />{item.name}</span><button disabled={equipmentMutation.isPending} type="button" onClick={() => equipmentMutation.mutate({ type: 'unequip_item', slot })}>Unequip</button></> : <span>Empty</span>}</article>; })}</div></section>
          </div>
        </section>
        <section className="play-panel play-inventory-panel">
          <div className="play-panel-heading"><h3>Inventory</h3><button className="play-section-edit" type="button" aria-label="Add or edit inventory items" onClick={() => setEditorSection('inventory')}><FiPlus aria-hidden="true" /></button></div>
          {info.inventory.length ? <div className="play-card-grid play-inventory-list">{sortedInventory.map((item) => <article className="play-inventory-card" key={item.clientId}>
            <div className="play-inventory-identity"><ItemTypeIcon type={item.item_type} className="play-inventory-icon" /><h4>{item.name || 'Unnamed item'}</h4><span className="play-item-type">{item.item_type} ×{item.quantity}</span><p className="play-item-description">{item.description || 'No description provided.'}</p>{itemTypeSlots[item.item_type].length > 0 && <div className="play-inventory-actions"><div className="play-equip-actions">{itemTypeSlots[item.item_type].map((slot) => <button disabled={equipmentMutation.isPending || savePending || info.equipped_items[slot] === String(item.id)} key={slot} type="button" onClick={() => equip(slot, String(item.id))}>{info.equipped_items[slot] === String(item.id) ? `${equipmentSlotLabels[slot]} equipped` : `Equip ${equipmentSlotLabels[slot]}`}</button>)}</div></div>}</div>
            <div className="play-inventory-details"><dl className="play-item-modifiers">{abilities.map((ability) => { const modifier = item[`${ability}_modifier`]; return <div className={modifier === 0 ? 'is-neutral' : ''} key={ability}><dt>{ability.toUpperCase()}</dt><dd className={modifier > 0 ? 'is-positive' : modifier < 0 ? 'is-negative' : 'is-neutral'}>{modifier >= 0 ? '+' : ''}{modifier}</dd></div>; })}</dl><span className="play-effectiveness"><small>Effectiveness</small><strong>{item.effectiveness}</strong></span><button className="play-delete-item" disabled={equipmentMutation.isPending || savePending} type="button" aria-label={`Delete ${item.name || 'inventory item'}`} onClick={() => setItemToDelete(item)}>Delete</button></div>
          </article>)}</div> : <p>No inventory items.</p>}
        </section>
      </section>
      <section hidden={section !== 'Story'} aria-label="Story and locations">
        <section className="play-panel play-background-panel"><div className="play-panel-heading"><h3>Background</h3><button className="play-section-edit" type="button" aria-label="Edit background" onClick={() => setEditorSection('background')}><FiEdit3 aria-hidden="true" /></button></div><p>{info.background || 'No background provided.'}</p></section>
        <section className="play-panel play-locations-panel">
          <div className="play-panel-heading"><h3>Locations</h3><button className="play-section-edit" type="button" aria-label="Add or edit locations" onClick={() => setEditorSection('locations')}><FiPlus aria-hidden="true" /></button></div>
          {info.locations.length ? <div className="play-card-grid play-location-list">{info.locations.map((location) => <article key={location.clientId}><div className="play-location-heading"><h4>{location.name || 'Unnamed location'}</h4><span>{location.relation || 'No relation'}</span></div><p>{location.background || 'No location background provided.'}</p></article>)}</div> : <p>No locations.</p>}
        </section>
      </section>
      </fieldset>
      <PopupModal isOpen={equipmentPopupOpen} isSuccess={false} title="Unable to equip item" message={equipmentMessage} onClose={() => setEquipmentPopupOpen(false)} />
      <PopupModal isOpen={savePopup.open} isSuccess={savePopup.success} title={savePopup.success ? 'Saved' : 'Save failed'} message={savePopup.message} onClose={() => setSavePopup((current) => ({ ...current, open: false }))} />
      <PopupModal
        isOpen={Boolean(itemToDelete)}
        isSuccess={false}
        title="Delete inventory item?"
        message={itemToDelete ? `${itemToDelete.name || 'This item'} will be removed from this character and permanently deleted.` : ''}
        actions={<>
          <button type="button" disabled={savePending} onClick={() => setItemToDelete(null)}>Cancel</button>
          <button className="play-confirm-delete" type="button" disabled={savePending} onClick={() => void deleteInventoryItem()}>{savePending ? 'Deleting…' : 'Delete item'}</button>
        </>}
        onClose={() => { if (!savePending) setItemToDelete(null); }}
      />
      {editorSection && <SheetSectionEditorModal info={info} kind={kind} section={editorSection} onClose={() => setEditorSection(null)} />}
    </article>
  );
}
