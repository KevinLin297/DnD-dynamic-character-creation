import { Link, useParams } from 'react-router-dom';
import CharacterPlayView from '../components/CharacterPlayView';
import { usePlayerQuery } from '../hooks/usePlayers';

function SelectedCharacter({ infoId }: { infoId: string }) {
  const query = usePlayerQuery(infoId);
  return <CharacterPlayView query={query} label="Player" listPath="/char_list" />;
}

export default function PlayCharacter() {
  const { infoId } = useParams();

  if (!infoId) {
    return (
      <section className="play-empty-state">
        <h2>No playable character selected</h2>
        <p>Select a saved character to play, or create a new character first.</p>
        <div className="play-empty-actions">
          <Link className="button play-empty-action" to="/char_list">Select a character</Link>
          <Link className="button play-empty-action" to="/create">Create a character</Link>
        </div>
      </section>
    );
  }

  return <SelectedCharacter infoId={infoId} />;
}
