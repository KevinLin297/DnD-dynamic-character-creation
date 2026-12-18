import type { ReactNode } from 'react';
import { abilities, type EditableInfo } from './player_info';

type Props = {
  character: EditableInfo;
  busy: boolean;
  onPlay: () => void;
  onEdit: () => void;
  onRemove: () => void;
  children?: ReactNode;
};

export default function CharacterCard({ character, busy, onPlay, onEdit, onRemove, children }: Props) {
  const label = 'type' in character ? 'NPC' : 'Character';
  return (
    <div className="character-card">
      <div className="character-card-top">
        <div className="character-image-box">
          {character.image_url ? (
            <img src={character.image_url} alt={character.name} className="character-card-image" />
          ) : (
            <div className="character-placeholder">No Image</div>
          )}
        </div>
        <div className="character-info">
          <div className="character-name-row">
            <h3>{character.name || 'Unnamed ' + label}</h3>
            {children}
          </div>
          {'type' in character && <p><strong>Type:</strong> {character.type}</p>}
          <p><strong>Level:</strong> {character.level ?? 1}</p>
          <p><strong>Race:</strong> {character.races?.join(', ') || 'Unknown'}</p>
          <p><strong>Class:</strong> {character.classes?.join(', ') || 'Unknown'}</p>
          <p><strong>Alignment:</strong> {character.alignment || 'Unknown'}</p>
          <div className="character-actions">
            <button type="button" className="character-action-button" onClick={onPlay} disabled={busy}>Play</button>
            <button type="button" className="character-action-button character-edit-button" onClick={onEdit} disabled={busy}>Edit</button>
            <button type="button" className="character-action-button character-remove-button" onClick={onRemove} disabled={busy}>Remove</button>
          </div>
        </div>
        <section className="character-abilities" aria-label={(character.name || label) + ' ability scores'}>
          <h4>Ability Scores</h4>
          <dl className="ability-score-grid">
            {abilities.map(ability => (
              <div className="ability-score" key={ability}>
                <dt>{ability.toUpperCase()}</dt>
                <dd>{character[ability]}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <div className="character-background-section">
        <h4>Background</h4>
        <p>{character.background || 'No background provided.'}</p>
      </div>
    </div>
  );
}
