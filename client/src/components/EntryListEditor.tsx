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
const emptyModifierInputs = () => ({ str_modifier: '0', dex_modifier: '0', con_modifier: '0', int_modifier: '0', wis_modifier: '0', cha_modifier: '0' });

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
  const [modifierInputs, setModifierInputs] = useState(emptyModifierInputs);
  const [error, setError] = useState('');
  const entryLimit = tone === 'status' ? VALIDATION_LIMITS.statuses : VALIDATION_LIMITS.skills;
  const atLimit = entries.length >= entryLimit;

  const add = () => {
    const modifiers = emptyModifiers();
    abilities.forEach((ability) => {
      const field = `${ability}_modifier` as const;
      const parsed = Number(modifierInputs[field]);
      modifiers[field] = Number.isInteger(parsed) ? Math.max(-VALIDATION_LIMITS.modifier, Math.min(VALIDATION_LIMITS.modifier, parsed)) : 0;
    });
    const entry = { clientId: newClientId(), name: name.trim(), description: effect.trim(), ...modifiers };
    const validationError = descriptionRequired ? skillError(entry) : (!entry.name ? 'Status name is required.' : null);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (atLimit) {
      setError(`${title} supports up to ${entryLimit} entries.`);
      return;
    }
    onAdd(entry);
    setName('');
    setEffect('');
    setModifierInputs(emptyModifierInputs());
    setError('');
  };

  return (
    <section className={`entry-list-section entry-list-${tone}`} aria-labelledby={`${nameId}-heading`}>
      <div className="entry-list-heading">
        <div>
          <p className="entry-list-eyebrow">{tone === 'status' ? 'Active conditions' : 'Always available'}</p>
          <h3 id={`${nameId}-heading`}>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        <span aria-label={`${entries.length} of ${entryLimit} ${title.toLowerCase()}`}>{entries.length} / {entryLimit}</span>
      </div>
      <div className="entry-list-editor">
        <div className="entry-primary-fields">
          <label htmlFor={nameId}><span>{tone === 'status' ? 'Status name' : 'Passive name'}</span><input id={nameId} placeholder={`Enter ${title.slice(0, -1).toLowerCase()} name`} className="form-input" disabled={disabled} maxLength={VALIDATION_LIMITS.shortText} value={name} onChange={(event) => setName(event.target.value)} /></label>
          {descriptionRequired && <label htmlFor={descriptionId}><span>Effect description</span><textarea id={descriptionId} placeholder="Describe when this passive applies" disabled={disabled} maxLength={VALIDATION_LIMITS.text} value={effect} onChange={(event) => setEffect(event.target.value)} /></label>}
        </div>
        <div className="entry-editor-footer">
          <fieldset className="entry-modifier-editor">
          <legend>Modifiers</legend>
          {abilities.map((ability) => {
            const field = `${ability}_modifier` as const;
            return <label key={ability}>{ability.toUpperCase()}<input aria-label={`${title} ${ability.toUpperCase()} modifier`} disabled={disabled} type="text" inputMode="numeric" pattern="-?[0-9]*" value={modifierInputs[field]} onChange={(event) => {
              const value = event.target.value;
              if (!/^-?\d*$/.test(value)) return;
              if (value !== '' && value !== '-') {
                const parsed = Number(value);
                if (parsed < -VALIDATION_LIMITS.modifier || parsed > VALIDATION_LIMITS.modifier) return;
              }
              setModifierInputs((current) => ({ ...current, [field]: value }));
            }} onBlur={() => setModifierInputs((current) => ({ ...current, [field]: current[field] === '' || current[field] === '-' ? '0' : current[field] }))} /></label>;
          })}
          </fieldset>
          <button className="button entry-list-add" aria-label={`Add ${tone === 'status' ? 'status' : 'passive'}`} disabled={disabled || atLimit} type="button" onClick={add}>Add</button>
        </div>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {entries.length === 0 ? <p>No {title.toLowerCase()} added.</p> : (
        <div className="entry-list-grid">
          {entries.map((entry) => (
            <article className="entry-list-card" key={entry.clientId}>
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
