import { Link, useParams } from 'react-router-dom';
import PlayInfo from '../components/PlayInfo';
import LoadingModal from '../components/loading_modal';
import { useNpcQuery } from '../hooks/useNpcs';

function SelectedNpc({ infoId }: { infoId: string }) {
  const { data, isLoading, isError, isFetching, refetch } = useNpcQuery(infoId);
  if (isLoading) return <LoadingModal isOpen description="Loading NPC..." />;
  if (isError || !data) return <section className="play-empty-state play-load-state"><h2>Unable to load this NPC</h2><p>The saved NPC may be unavailable, or your session may need to be refreshed.</p><div className="play-empty-actions"><button className="button play-empty-action" disabled={isFetching} type="button" onClick={() => refetch()}>{isFetching ? 'Retrying…' : 'Try again'}</button><Link className="button play-empty-action" to="/npc_list">Back to NPCs</Link></div></section>;
  return <PlayInfo info={data} label="NPC" />;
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
