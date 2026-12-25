import { Link, useParams } from 'react-router-dom';
import CharacterPlayView from '../components/CharacterPlayView';
import { useNpcQuery } from '../hooks/useNpcs';

function SelectedNpc({ infoId }: { infoId: string }) {
  const query = useNpcQuery(infoId);
  return <CharacterPlayView query={query} label="NPC" listPath="/npc_list" />;
}

export default function PlayNpc() {
  const { infoId } = useParams();

  if (!infoId) {
    return (
      <section className="play-empty-state">
        <h2>No NPC selected</h2>
        <p>Select a saved NPC to play, or create a new NPC first.</p>
        <div className="play-empty-actions">
          <Link className="button play-empty-action" to="/npc_list">Select an NPC</Link>
          <Link className="button play-empty-action" to="/create-npc">Create an NPC</Link>
        </div>
      </section>
    );
  }

  return <SelectedNpc infoId={infoId} />;
}
