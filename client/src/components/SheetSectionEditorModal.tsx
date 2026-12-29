import { useDialogFocus } from '../hooks/useDialogFocus';
import { abilities } from './player_info';
import { useState } from 'react';
import axios from 'axios';
import CloseButton from './CloseButton';
import { itemTypeOptions, type EditableInfo, type InfoLocation, type InventoryItem, type PlayEntityKind } from './player_info';
import { itemError, locationError, normalizeItem, normalizeLocation, VALIDATION_LIMITS } from '../validation/character';
import { useSaveCharacter } from '../hooks/useSaveCharacter';

export type SheetEditorSection = 'background' | 'locations' | 'inventory';

type Props = {
  info: EditableInfo;
  kind: PlayEntityKind;
  section: SheetEditorSection;
  onClose: () => void;
};

const sectionTitle: Record<SheetEditorSection, string> = { background: 'Edit Background', locations: 'Add or Edit Location', inventory: 'Add or Edit Item' };

export default function SheetSectionEditorModal({ info, kind, section, onClose }: Props) {
  const [revision] = useState(info.sheet_revision);
  const [background, setBackground] = useState(info.background);
  const [selectedRecordId, setSelectedRecordId] = useState('new');
  const [locationDraft, setLocationDraft] = useState<InfoLocation>(() => normalizeLocation());
  const [itemDraft, setItemDraft] = useState<InventoryItem>(() => normalizeItem());
  const [error, setError] = useState('');
  const saveMutation = useSaveCharacter(kind);
  const pending = saveMutation.isPending;
  const dialog = useDialogFocus<HTMLElement>(true, onClose, pending);

  const persist = async (updatedInfo: EditableInfo) => {
    if (revision !== info.sheet_revision || (selectedRecordId !== 'new' && section !== 'background'
      && !info[section].some(entry => entry.clientId === selectedRecordId))) {
      setError('This sheet changed. Copy your edits and reopen the editor.');
      return;
    }
    setError('');
    try {
      await saveMutation.mutateAsync({ info: updatedInfo, section });
      onClose();
    } catch (saveError) {
      setError(axios.isAxiosError(saveError) && typeof saveError.response?.data?.error === 'string'
        ? saveError.response.data.error
        : `${sectionTitle[section]} could not be saved. Try again.`);
    }
  };

  const selectLocation = (clientId: string) => {
    setSelectedRecordId(clientId);
    const location = info.locations.find((entry) => entry.clientId === clientId);
    setLocationDraft(location ? { ...location } : normalizeLocation());
    setError('');
  };

  const selectItem = (clientId: string) => {
    setSelectedRecordId(clientId);
    const item = info.inventory.find((entry) => entry.clientId === clientId);
    setItemDraft(item ? { ...item } : normalizeItem());
    setError('');
  };

  const save = async () => {
    if (section === 'background') {
      await persist({ ...info, background });
      return;
    }

    if (section === 'locations') {
      const invalid = locationError(locationDraft);
      if (invalid) { setError(invalid); return; }
      if (selectedRecordId === 'new' && info.locations.length >= 50) {
        setError('Locations support up to 50 entries.');
        return;
      }
      const location = normalizeLocation({
        ...locationDraft,
        id: selectedRecordId === 'new' ? '' : locationDraft.id,
        clientId: selectedRecordId === 'new' ? '' : locationDraft.clientId,
      });
      const locations = selectedRecordId === 'new'
        ? [...info.locations, location]
        : info.locations.map((entry) => entry.clientId === selectedRecordId ? location : entry);
      await persist({ ...info, locations });
      return;
    }

    const invalid = itemError(itemDraft);
    if (invalid) { setError(invalid); return; }
    if (selectedRecordId === 'new' && info.inventory.length >= VALIDATION_LIMITS.items) {
      setError(`Inventory supports up to ${VALIDATION_LIMITS.items} items.`);
      return;
    }
    const item = normalizeItem({
      ...itemDraft,
      id: selectedRecordId === 'new' ? '' : itemDraft.id,
      clientId: selectedRecordId === 'new' ? '' : itemDraft.clientId,
    });
    const inventory = selectedRecordId === 'new'
      ? [...info.inventory, item]
      : info.inventory.map((entry) => entry.clientId === selectedRecordId ? item : entry);
    await persist({ ...info, inventory });
  };

  const removeSelected = async () => {
    if (selectedRecordId === 'new') return;
    if (section === 'locations') {
      await persist({ ...info, locations: info.locations.filter((entry) => entry.clientId !== selectedRecordId) });
    } else if (section === 'inventory') {
      await persist({ ...info, inventory: info.inventory.filter((entry) => entry.clientId !== selectedRecordId) });
    }
  };

  const saveLabel = section === 'background'
    ? 'Save background'
    : selectedRecordId === 'new'
      ? section === 'locations' ? 'Add location' : 'Add item'
      : section === 'locations' ? 'Save location' : 'Save item';

  return (
    <div className="popup-overlay" role="presentation" onClick={() => { if (!pending) onClose(); }}>
      <section {...dialog} className="popup-modal sheet-editor-modal" role="dialog" aria-modal="true" aria-labelledby="sheet-editor-title" onClick={(event) => event.stopPropagation()}>
        <CloseButton className="popup-modal__close" disabled={pending} label={`Close ${sectionTitle[section]}`} onClick={onClose} />
        <div className="sheet-editor-heading"><p className="play-eyebrow">In-place editing</p><h3 id="sheet-editor-title">{sectionTitle[section]}</h3></div>
        {error && <p className="play-action-error" role="alert">{error}</p>}

        {section === 'background' && <div className="sheet-background-editor"><textarea aria-label="Character background" placeholder="Character background" disabled={pending} maxLength={VALIDATION_LIMITS.text} value={background} onChange={(event) => setBackground(event.target.value)} /></div>}

        {section === 'locations' && <div className="sheet-single-record-editor">
          <div className="sheet-record-picker"><select aria-label="Location to edit" disabled={pending} value={selectedRecordId} onChange={(event) => selectLocation(event.target.value)}><option value="new">New location</option>{info.locations.map((location) => <option key={location.clientId} value={location.clientId}>{location.name || 'Unnamed location'}</option>)}</select></div>
          <article className="sheet-editor-form">
            <input aria-label="Location name" placeholder="Location name" disabled={pending} maxLength={VALIDATION_LIMITS.shortText} value={locationDraft.name} onChange={(event) => setLocationDraft((current) => ({ ...current, name: event.target.value }))} />
            <input aria-label="Location relation" placeholder="Relation" disabled={pending} maxLength={VALIDATION_LIMITS.locationText} value={locationDraft.relation} onChange={(event) => setLocationDraft((current) => ({ ...current, relation: event.target.value }))} />
            <textarea className="sheet-wide-field" aria-label="Location background" placeholder="Location background" disabled={pending} maxLength={VALIDATION_LIMITS.locationText} value={locationDraft.background} onChange={(event) => setLocationDraft((current) => ({ ...current, background: event.target.value }))} />
          </article>
        </div>}

        {section === 'inventory' && <div className="sheet-single-record-editor">
          <div className="sheet-record-picker"><select aria-label="Item to edit" disabled={pending} value={selectedRecordId} onChange={(event) => selectItem(event.target.value)}><option value="new">New item</option>{info.inventory.map((item) => <option key={item.clientId} value={item.clientId}>{item.name || 'Unnamed item'}</option>)}</select></div>
          <article className="sheet-editor-form">
            <input aria-label="Item name" placeholder="Item name" disabled={pending} maxLength={VALIDATION_LIMITS.shortText} value={itemDraft.name} onChange={(event) => setItemDraft((current) => ({ ...current, name: event.target.value }))} />
            <select aria-label="Item type" disabled={pending} value={itemDraft.item_type} onChange={(event) => setItemDraft((current) => ({ ...current, item_type: event.target.value as InventoryItem['item_type'] }))}>{itemTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}</select>
            <label><span>Quantity</span><input aria-label="Quantity" placeholder="1" disabled={pending} type="number" min="1" max="99" value={itemDraft.quantity} onChange={(event) => setItemDraft((current) => ({ ...current, quantity: Number(event.target.value) }))} /></label>
            <label><span>Effectiveness</span><input aria-label="Effectiveness" placeholder="0" disabled={pending} type="number" min="0" max={VALIDATION_LIMITS.effectiveness} value={itemDraft.effectiveness || ''} onChange={(event) => setItemDraft((current) => ({ ...current, effectiveness: event.target.value === '' ? 0 : Number(event.target.value) }))} /></label>
            <textarea className="sheet-wide-field" aria-label="Item description" placeholder="Item description" disabled={pending} maxLength={VALIDATION_LIMITS.text} value={itemDraft.description} onChange={(event) => setItemDraft((current) => ({ ...current, description: event.target.value }))} />
            <fieldset className="sheet-item-modifiers"><legend>Ability modifiers</legend>{abilities.map((ability) => <label key={ability}>{ability.toUpperCase()}<input disabled={pending} type="number" min={-VALIDATION_LIMITS.modifier} max={VALIDATION_LIMITS.modifier} placeholder="0" value={itemDraft[`${ability}_modifier`] || ''} onChange={(event) => setItemDraft((current) => ({ ...current, [`${ability}_modifier`]: event.target.value === '' ? 0 : Number(event.target.value) }))} /></label>)}</fieldset>
          </article>
        </div>}

        <div className="effects-editor-actions">
          <button type="button" disabled={pending} onClick={onClose}>Cancel</button>
          {section !== 'background' && selectedRecordId !== 'new' && <button className="sheet-remove-button" disabled={pending} type="button" onClick={() => void removeSelected()}>Remove</button>}
          <button className="button" type="button" disabled={pending} onClick={() => void save()}>{pending ? 'Saving…' : saveLabel}</button>
        </div>
      </section>
    </div>
  );
}
