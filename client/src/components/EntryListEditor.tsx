import { useId, useState } from 'react';
import { BiX } from 'react-icons/bi';
import { VALIDATION_LIMITS, skillError } from '../validation/character';

export type NameDescriptionEntry = {
  clientId: string;
  name: string;
  description: string;
};

type Props = {
  title: string;
  description: string;
  entries: NameDescriptionEntry[];
  onAdd: (entry: NameDescriptionEntry) => void;
  onRemove: (clientId: string) => void;
  disabled: boolean;
};

function newClientId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function EntryListEditor({ title, description, entries, onAdd, onRemove, disabled }: Props) {
  const nameId = useId();
  const descriptionId = useId();
  const [name, setName] = useState('');
  const [effect, setEffect] = useState('');
  const [error, setError] = useState('');
  const atLimit = entries.length >= VALIDATION_LIMITS.skills;

  const add = () => {
    const entry = { clientId: newClientId(), name: name.trim(), description: effect.trim() };
    const validationError = skillError(entry);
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
    setError('');
  };

  return (
    <section className="entry-list-section" aria-labelledby={`${nameId}-heading`}>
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
        <label htmlFor={descriptionId}>Description of effect</label>
        <textarea id={descriptionId} disabled={disabled} maxLength={VALIDATION_LIMITS.text} value={effect} onChange={(event) => setEffect(event.target.value)} />
        <button className="button entry-list-add" disabled={disabled || atLimit} type="button" onClick={add}>Add {title === 'Skills & Passives' ? 'Skill or Passive' : title.slice(0, -1)}</button>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {entries.length === 0 ? <p>No {title.toLowerCase()} added.</p> : (
        <div className="entry-list-grid">
          {entries.map((entry) => (
            <article key={entry.clientId}>
              <div>
                <h4>{entry.name}</h4>
                <p>{entry.description}</p>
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
