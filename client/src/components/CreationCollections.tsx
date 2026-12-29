import { useState } from 'react';
import axios from 'axios';
import { BiX } from 'react-icons/bi';
import { FiCopy, FiEdit3 } from 'react-icons/fi';
import { abilities, itemTypeOptions, type EditableInfo, type InventoryItem, type NpcAction, type PlayerAction, type PlayEntityKind as InfoKind } from './player_info';
import ItemTypeIcon from './ItemTypeIcon';
import { sortInventoryByType } from './playTools';
import { fetchItemCopy, fetchLocationCopy } from '../hooks/useCopyResources';
import { itemError as validateItem, locationError as validateLocation, normalizeItem, parseEffectivenessInput, VALIDATION_LIMITS } from '../validation/character';

type Props = {
  children: (editing: string) => React.ReactNode;
  charInfo: EditableInfo;
  dispatch: (action: PlayerAction | NpcAction) => void;
  section: string;
  kind: InfoKind;
  busy: boolean;
  copying: 'location' | 'item' | null;
  setCopying: (value: 'location' | 'item' | null) => void;
  successPop: (message: string) => void;
  failPop: (message: string) => void;
};

export default function CreationCollections({children, charInfo, dispatch, section, kind, busy, copying, setCopying, successPop, failPop}: Props) {
  const locationCopyLoading = copying === 'location';
  const itemCopyLoading = copying === 'item';
  const [locationCopyReference, setLocationCopyReference] = useState('');
  const [itemCopyId, setItemCopyId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [locationName, setLocationName] = useState('');
  const [locationRelation, setLocationRelation] = useState('');
  const [locationBackground, setLocationBackground] = useState('');
  const [editingLocationClientId, setEditingLocationClientId] = useState('');

  const [locationError, setLocationError] = useState('');
  const emptyItem = (): InventoryItem => normalizeItem();
  const [itemDraft, setItemDraft] = useState<InventoryItem>(emptyItem);
  const [effectivenessText, setEffectivenessText] = useState('0');
  const [editingItemClientId, setEditingItemClientId] = useState('');
  const [inventoryError, setInventoryError] = useState('');
  function handleEnterKey(e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addLocation();
    }
  }

  const addLocation = () => {
    const error = validateLocation({ name: locationName, relation: locationRelation, background: locationBackground });
    if (error) {
      setLocationError(error);
      return;
    }

    setLocationError('');
    if (editingLocationClientId) {
      dispatch({
        type: 'UPDATE_LOCATION',
        location: {
          id: locationId,
          clientId: editingLocationClientId,
          name: locationName,
          relation: locationRelation,
          background: locationBackground,
        },
      });
    } else {
      dispatch({
        type: 'ADD_LOCATION',
        location: {
          id: locationId,
          clientId: '',
          name: locationName,
          relation: locationRelation,
          background: locationBackground,
        },
      });
    }

    cancelLocationEdit();
  };

  const cancelLocationEdit = () => {
    setEditingLocationClientId('');
    setLocationError('');
    setLocationId('');
    setLocationName('');
    setLocationRelation('');
    setLocationBackground('');
  };

  const removeLocation = (clientId: string) => {
    dispatch({ type: 'REMOVE_LOCATION', clientId });
    if (editingLocationClientId === clientId) cancelLocationEdit();
  }

  const copyRecordId = async (value: string, label: string) => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(value);
      successPop(`${label} ID copied.`);
    } catch {
      failPop(`Unable to copy the ${label.toLowerCase()} ID.`);
    }
  };

  const saveItemDraft = () => {
    const effectiveness = parseEffectivenessInput(effectivenessText);
    if (effectiveness === null) {
      setInventoryError(`Effectiveness must be a whole number from 0 to ${VALIDATION_LIMITS.effectiveness}.`);
      return;
    }
    const item = normalizeItem({ ...itemDraft, effectiveness });
    const error = validateItem(item);
    if (error) { setInventoryError(error); return; }
    if (!editingItemClientId && charInfo.inventory.length >= VALIDATION_LIMITS.items) {
      setInventoryError(`Inventory supports up to ${VALIDATION_LIMITS.items} items.`);
      return;
    }
    dispatch({ type: editingItemClientId ? 'UPDATE_ITEM' : 'ADD_ITEM', item } as PlayerAction | NpcAction);
    setItemDraft(emptyItem());
    setEffectivenessText('0');
    setEditingItemClientId('');
    setInventoryError('');
  };

  const updateItemNumber = (field: keyof InventoryItem, value: string) => {
    setItemDraft((current) => ({ ...current, [field]: Number(value) }));
  };

  const editItem = (item: InventoryItem) => {
    setItemDraft({ ...item });
    setEffectivenessText(String(item.effectiveness));
    setEditingItemClientId(item.clientId);
    setInventoryError('');
  };

  const cancelItemEdit = () => {
    setItemDraft(emptyItem());
    setEffectivenessText('0');
    setEditingItemClientId('');
    setInventoryError('');
  };

  const removeItem = (clientId: string) => {
    dispatch({ type: 'REMOVE_ITEM', clientId });
    if (editingItemClientId === clientId) cancelItemEdit();
  };

  const copyLocationById = async () => {
    const match = /^(players|npcs):(\d+)$/.exec(locationCopyReference.trim());
    if (!match) {
      failPop('Enter a location reference such as players:42 or npcs:42.');
      return;
    }
    setCopying('location');
    try {
      const location = await fetchLocationCopy(match[1] as InfoKind, match[2]);
      setLocationId('');
      setEditingLocationClientId('');
      setLocationName(location.name);
      setLocationRelation(location.relation);
      setLocationBackground(location.background);
      setLocationCopyReference('');
      setLocationError('');
      successPop('Location copied into the add form. Review it, then select Add.');
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      failPop(status === 404 ? 'No owned location was found for that reference.' : 'Unable to copy that location. Please try again.');
    } finally {
      setCopying(null);
    }
  };

  const copyItemById = async () => {
    const requestedId = itemCopyId.trim();
    if (!/^\d+$/.test(requestedId)) {
      failPop('Enter a numeric item ID to copy.');
      return;
    }
    setCopying('item');
    try {
      const item = await fetchItemCopy(requestedId);
      const copiedItem = normalizeItem({ ...item, id: '', clientId: '' });
      setItemDraft(copiedItem);
      setEffectivenessText(String(copiedItem.effectiveness));
      setEditingItemClientId('');
      setItemCopyId('');
      setInventoryError('');
      successPop('Item copied into the add form. Review it, then select Add Item.');
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      failPop(status === 404 ? 'No owned item was found for that ID.' : 'Unable to copy that item. Please try again.');
    } finally {
      setCopying(null);
    }
  };

  const sortedInventory = sortInventoryByType(charInfo.inventory);
  return <>
    <section hidden={section !== 'Locations'} className="locations-section" id="create-locations">
      <div className="section-copy-heading">
        <h3>Locations</h3>
        <div className="record-copy-lookup">
          <input id="location-copy-reference" aria-label="Copy location by ID" className="form-input" value={locationCopyReference} onChange={(event) => setLocationCopyReference(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void copyLocationById(); } }} placeholder="Location ID (players:42 or npcs:42)" disabled={locationCopyLoading || busy} />
          <button className="button" type="button" onClick={() => void copyLocationById()} disabled={locationCopyLoading || busy}>{locationCopyLoading ? 'Copying…' : 'Copy'}</button>
        </div>
      </div>
      {locationError && <p className="error-message">{locationError}</p>}
      <div className="location-editor">
        <input name="locationName" aria-label="Location name" maxLength={VALIDATION_LIMITS.shortText} value={locationName} onChange={(e) => setLocationName(e.target.value)} onKeyDown={handleEnterKey} placeholder="Location name" />
        <input name="locationRelation" aria-label="Location relation" maxLength={VALIDATION_LIMITS.locationText} value={locationRelation} onChange={(e) => setLocationRelation(e.target.value)} placeholder="Relation" />
        <label className="location-background-field">
          <textarea className="location-background-input" name="locationBackground" aria-label="Location background" maxLength={VALIDATION_LIMITS.locationText} value={locationBackground} onChange={(e) => setLocationBackground(e.target.value)} />
          {!locationBackground && <span aria-hidden="true">Location background</span>}
        </label>
        <button className="location-add-button" disabled={busy} type="button" onClick={addLocation}>{editingLocationClientId ? 'Update location' : 'Add location'}</button>
        {editingLocationClientId && <button className="button" type="button" onClick={cancelLocationEdit}>Cancel</button>}
      </div>
      {charInfo.locations.length === 0 ? <p className="locations-empty">No locations added.</p> : (
        <div className="location-card-list">
          {charInfo.locations.map((location) => (
            <article className="location-card" key={location.clientId}>
              <div className="location-card-heading">
                <span className="record-name-with-copy"><strong>{location.name}</strong>{location.id && <button className="copy-record-id" type="button" aria-label={`Copy ${location.name} location ID`} title="Copy location ID" onClick={() => void copyRecordId(`${kind}:${location.id}`, 'Location')}><FiCopy aria-hidden="true" /></button>}</span>
                <span className="location-card-relation">{location.relation}</span>
              </div>
              <p className="location-card-background">{location.background}</p>
              <div className="location-card-actions">
                <button disabled={busy} type="button" className="location-row-action edit-button" onClick={() => {
                  setLocationName(location.name);
                  setLocationRelation(location.relation);
                  setLocationBackground(location.background);
                  setLocationId(String(location.id || ''));
                  setEditingLocationClientId(location.clientId);
                }}><FiEdit3 aria-hidden="true" /> Edit</button>
                <button disabled={busy} type="button" className="location-row-action remove-button" aria-label={`Remove ${location.name}`} onClick={() => removeLocation(location.clientId)}><BiX className='xicon'/> Remove</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>

  <section hidden={section !== 'Inventory'} className="inventory-section" id="create-inventory">
    <div className="inventory-heading">
      <div>
        <h3>Inventory</h3>
      </div>
      <span>{charInfo.inventory.length} / {VALIDATION_LIMITS.items} items</span>
    </div>
    <div className="record-copy-lookup inventory-copy-lookup">
      <input id="item-copy-id" aria-label="Copy item by ID" className="form-input" inputMode="numeric" value={itemCopyId} onChange={(event) => setItemCopyId(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void copyItemById(); } }} placeholder="Item ID" disabled={itemCopyLoading || busy} />
      <button className="button" type="button" onClick={() => void copyItemById()} disabled={itemCopyLoading || busy}>{itemCopyLoading ? 'Copying…' : 'Copy'}</button>
    </div>
    {inventoryError && <p className="error-message">{inventoryError}</p>}
    <div className="inventory-editor">
      <div className="inventory-identity-fields">
        <input className="form-input" aria-label="Item name" disabled={busy} maxLength={VALIDATION_LIMITS.shortText} placeholder="Item name" value={itemDraft.name} onChange={(event) => setItemDraft((item) => ({ ...item, name: event.target.value }))} />
        <span className="inventory-type-input">
          <ItemTypeIcon type={itemDraft.item_type} className="item-type-icon" />
          <select className="form-input" aria-label="Item type" disabled={busy} value={itemDraft.item_type} onChange={(event) => setItemDraft((item) => ({ ...item, item_type: event.target.value as InventoryItem['item_type'] }))}>{itemTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}</select>
        </span>
        <input className="form-input" aria-label="Quantity" placeholder="Quantity" disabled={busy} type="number" min="1" max="99" value={itemDraft.quantity} onChange={(event) => updateItemNumber('quantity', event.target.value)} />
        <textarea className="form-input inventory-description-input" aria-label="Item description" disabled={busy} maxLength={VALIDATION_LIMITS.text} placeholder="Item description" value={itemDraft.description} onChange={(event) => setItemDraft((item) => ({ ...item, description: event.target.value }))} />
      </div>

      <fieldset className="inventory-modifiers">
        <legend>Ability modifiers <span>Optional</span></legend>
        <div className="inventory-modifier-grid">
          {abilities.map((ability) => (
            <label className="inventory-modifier-cell" key={ability}>
              <span>{ability.toUpperCase()}</span>
              <input aria-label={`${ability.toUpperCase()} item modifier`} className="form-input" disabled={busy} type="number" min={-VALIDATION_LIMITS.modifier} max={VALIDATION_LIMITS.modifier} value={itemDraft[`${ability}_modifier`]} onChange={(event) => updateItemNumber(`${ability}_modifier`, event.target.value)} />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="inventory-effectiveness-input">
        <input className="form-input" aria-label="Effectiveness" placeholder="Effectiveness" disabled={busy} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} value={effectivenessText} onChange={(event) => {
          if (event.target.value === '' || /^\d+$/.test(event.target.value)) setEffectivenessText(event.target.value);
        }} />
      </div>

      <div className="inventory-editor-actions">
        <span className="inventory-editor-buttons">
          <button className="button inventory-save-button" disabled={busy || (!editingItemClientId && charInfo.inventory.length >= VALIDATION_LIMITS.items)} type="button" onClick={saveItemDraft}>{editingItemClientId ? 'Update Item' : 'Add Item'}</button>
          {editingItemClientId && <button className="button inventory-cancel-button" disabled={busy} type="button" onClick={cancelItemEdit}>Cancel</button>}
        </span>
      </div>
    </div>
    <div className="inventory-saved-heading"><h4>Saved equipment</h4><span>{charInfo.inventory.length} items</span></div>
    {charInfo.inventory.length === 0 ? <p className="inventory-empty">No inventory items yet. Add the first item above.</p> : (
      <div className="inventory-list" aria-label="Saved inventory items">
        {sortedInventory.map((item) => (
          <article className="inventory-card" key={item.clientId}>
            <div className="inventory-card-body">
              <div className="inventory-card-heading">
                <ItemTypeIcon type={item.item_type} className="item-type-icon inventory-card-icon" />
                <div className="inventory-card-title"><h4>{item.name}</h4>{item.id && <button className="copy-record-id" type="button" aria-label={`Copy ${item.name} item ID`} title="Copy item ID" onClick={() => void copyRecordId(String(item.id), 'Item')}><FiCopy aria-hidden="true" /></button>}</div>
                <p className="inventory-item-type"><span>{item.item_type}</span><strong>×{item.quantity}</strong></p>
                <p className="inventory-item-description">{item.description || 'No description provided.'}</p>
              </div>
              <div className="inventory-card-details">
                <dl className="inventory-card-modifiers">
                  {abilities.map((ability) => (
                    <div className={item[`${ability}_modifier`] === 0 ? 'is-neutral' : ''} key={ability}>
                      <dt>{ability.toUpperCase()}</dt>
                      <dd className={item[`${ability}_modifier`] > 0 ? 'is-positive' : item[`${ability}_modifier`] < 0 ? 'is-negative' : 'is-neutral'}>{item[`${ability}_modifier`] >= 0 ? '+' : ''}{item[`${ability}_modifier`]}</dd>
                    </div>
                  ))}
                </dl>
                <p className="inventory-effectiveness"><strong>Effectiveness</strong><span>{item.effectiveness}</span></p>
              </div>
            </div>
            <div className="inventory-card-actions">
              <button className="inventory-item-action edit-button" type="button" disabled={busy} aria-label={`Edit ${item.name}`} onClick={() => editItem(item)}>Edit</button>
              <button className="inventory-item-action remove-button" type="button" disabled={busy} aria-label={`Remove ${item.name}`} onClick={() => removeItem(item.clientId)}><BiX className="xicon" aria-hidden="true" /> Remove</button>
            </div>
          </article>
        ))}
      </div>
    )}
  </section>
    {children(editingLocationClientId ? 'location' : editingItemClientId ? 'item' : '')}
  </>
}
