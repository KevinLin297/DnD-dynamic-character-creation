import { useDialogFocus } from '../hooks/useDialogFocus';
import { useState } from 'react';
import axios from 'axios';
import CloseButton from './CloseButton';
import EntryListEditor, { type NameDescriptionEntry } from './EntryListEditor';
import type { EditableInfo, PlayEntityKind } from './player_info';
import { normalizeSkill, normalizeStatus } from '../validation/character';
import { useSaveCharacter } from '../hooks/useSaveCharacter';

type Props = {
  info: EditableInfo;
  kind: PlayEntityKind;
  section: 'statuses' | 'passives';
  onClose: () => void;
};

export default function EffectsEditorModal({ info, kind, section, onClose }: Props) {
  const [draft, setDraft] = useState(() => ({ ...info, statuses: [...info.statuses], skills: [...info.skills] }));
  const [error, setError] = useState('');
  const saveMutation = useSaveCharacter(kind);
  const pending = saveMutation.isPending;
  const dialog = useDialogFocus<HTMLElement>(true, onClose, pending);

  const addStatus = (entry: NameDescriptionEntry) => {
    setDraft((current) => ({ ...current, statuses: [...current.statuses, normalizeStatus(entry)] }));
  };

  const addPassive = (entry: NameDescriptionEntry) => {
    setDraft((current) => ({ ...current, skills: [...current.skills, normalizeSkill(entry)] }));
  };

  const save = async () => {
    setError('');
    try {
      await saveMutation.mutateAsync({ info: draft, section: section === 'passives' ? 'skills' : 'statuses' });
      onClose();
    } catch (saveError) {
      setError(axios.isAxiosError(saveError) && typeof saveError.response?.data?.error === 'string'
        ? saveError.response.data.error
        : `${section === 'statuses' ? 'Statuses' : 'Passives'} could not be saved. Try again.`);
    }
  };

  return (
    <div className="popup-overlay" role="presentation" onClick={() => { if (!pending) onClose(); }}>
      <section {...dialog} className="popup-modal effects-editor-modal" role="dialog" aria-modal="true" aria-labelledby="effects-editor-title" onClick={(event) => event.stopPropagation()}>
        <CloseButton className="popup-modal__close" disabled={pending} label={`Close ${section} editor`} onClick={onClose} />
        <div className="effects-editor-heading">
          <p className="play-eyebrow">In-place editing</p>
          <h3 id="effects-editor-title">Edit {section === 'statuses' ? 'Statuses' : 'Passives'}</h3>
          <p>{section === 'statuses' ? 'Manage active conditions and their ability modifiers.' : 'Manage always-available effects and their ability modifiers.'}</p>
        </div>
        {error && <p className="play-action-error" role="alert">{error}</p>}
        <div className="effects-editor-sections">
          {section === 'statuses' ? <EntryListEditor
            title="Statuses"
            description=""
            entries={draft.statuses.map((status) => ({ ...status, description: '' }))}
            onAdd={addStatus}
            onRemove={(clientId) => setDraft((current) => ({ ...current, statuses: current.statuses.filter((status) => status.clientId !== clientId) }))}
            disabled={pending}
            descriptionRequired={false}
            tone="status"
          /> : <EntryListEditor
            title="Passives"
            description=""
            entries={draft.skills}
            onAdd={addPassive}
            onRemove={(clientId) => setDraft((current) => ({ ...current, skills: current.skills.filter((passive) => passive.clientId !== clientId) }))}
            disabled={pending}
            tone="passive"
          />}
        </div>
        <div className="effects-editor-actions">
          <button type="button" disabled={pending} onClick={onClose}>Cancel</button>
          <button className="button" type="button" disabled={pending} onClick={save}>{pending ? 'Saving…' : 'Save changes'}</button>
        </div>
      </section>
    </div>
  );
}
