import { useId, useState } from 'react';
import { BiX } from 'react-icons/bi';
import { VALIDATION_LIMITS, skillError } from '../validation/character';
import type { AbilityName } from './player_info';

export type NameDescriptionEntry = {
  clientId: string;
  name: string;
  description: string;
  str_modifier: number;
  dex_modifier: number;
  con_modifier: number;
  int_modifier: number;
  wis_modifier: number;
  cha_modifier: number;
};

type Props = {
  title: string;
  description: string;
  entries: NameDescriptionEntry[];
  onAdd: (entry: NameDescriptionEntry) => void;
  onRemove: (clientId: string) => void;
  disabled: boolean;
  descriptionRequired?: boolean;
  tone?: 'status' | 'passive';
};

const abilities: AbilityName[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const emptyModifiers = () => ({ str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0 });

function newClientId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function EntryListEditor({ title, description, entries, onAdd, onRemove, disabled, descriptionRequired = true, tone = 'passive' }: Props) {
  const nameId = useId();
  const descriptionId = useId();
  const [name, setName] = useState('');
  const [effect, setEffect] = useState('');
  const [modifiers, setModifiers] = useState(emptyModifiers);
  const [error, setError] = useState('');
  const atLimit = entries.length >= VALIDATION_LIMITS.skills;

  const add = () => {
    const entry = { clientId: newClientId(), name: name.trim(), description: effect.trim(), ...modifiers };
    const validationError = descriptionRequired ? skillError(entry) : (!entry.name ? 'Status name is required.' : null);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (atLimit) {
      setError(`${title} supports up to ${VALIDATION_LIMITS.skills} entries.`);
      return;
    }
    onAdd(entry);
    setName('');
    setEffect('');
    setModifiers(emptyModifiers());
    setError('');
  };

  return (
    <section className={`entry-list-section entry-list-${tone}`} aria-labelledby={`${nameId}-heading`}>
      <div className="entry-list-heading">
        <div>
          <h3 id={`${nameId}-heading`}>{title}</h3>
          <p>{description}</p>
        </div>
        <span>{entries.length} / {VALIDATION_LIMITS.skills}</span>
      </div>
      <div className="entry-list-editor">
        <label htmlFor={nameId}>Name</label>
        <input id={nameId} className="form-input" disabled={disabled} maxLength={VALIDATION_LIMITS.shortText} value={name} onChange={(event) => setName(event.target.value)} />
        {descriptionRequired && <><label htmlFor={descriptionId}>Description of effect</label><textarea id={descriptionId} disabled={disabled} maxLength={VALIDATION_LIMITS.text} value={effect} onChange={(event) => setEffect(event.target.value)} /></>}
        <fieldset className="entry-modifier-editor">
          <legend>Ability modifiers</legend>
          {abilities.map((ability) => <label key={ability}>{ability.toUpperCase()}<input aria-label={`${title} ${ability.toUpperCase()} modifier`} disabled={disabled} type="number" min={-VALIDATION_LIMITS.modifier} max={VALIDATION_LIMITS.modifier} value={modifiers[`${ability}_modifier`]} onChange={(event) => setModifiers((current) => ({ ...current, [`${ability}_modifier`]: Math.max(-VALIDATION_LIMITS.modifier, Math.min(VALIDATION_LIMITS.modifier, Number(event.target.value) || 0)) }))} /></label>)}
        </fieldset>
        <button className="button entry-list-add" disabled={disabled || atLimit} type="button" onClick={add}>Add {tone === 'status' ? 'Status' : 'Passive'}</button>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {entries.length === 0 ? <p>No {title.toLowerCase()} added.</p> : (
        <div className="entry-list-grid">
          {entries.map((entry) => (
            <article key={entry.clientId}>
              <div>
                <h4>{entry.name}</h4>
                {entry.description && <p>{entry.description}</p>}
                <div className="entry-modifier-list">{abilities.filter((ability) => entry[`${ability}_modifier`] !== 0).map((ability) => <span key={ability}>{ability.toUpperCase()} {entry[`${ability}_modifier`] >= 0 ? '+' : ''}{entry[`${ability}_modifier`]}</span>)}</div>
              </div>
              <button className="entry-list-remove remove-button" disabled={disabled} type="button" aria-label={`Remove ${entry.name}`} onClick={() => onRemove(entry.clientId)}>
                <BiX aria-hidden="true" /> Remove
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
