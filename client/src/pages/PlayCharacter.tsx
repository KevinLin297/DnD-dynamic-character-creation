import { Link, useParams } from 'react-router-dom';
import PlayInfo from '../components/PlayInfo';
import LoadingModal from '../components/loading_modal';
import { usePlayerQuery } from '../hooks/usePlayers';

function SelectedCharacter({ infoId }: { infoId: string }) {
  const { data, isLoading, isError, isFetching, refetch } = usePlayerQuery(infoId);
  if (isLoading) return <LoadingModal isOpen description="Loading player..." />;
  if (isError || !data) return <section className="play-empty-state play-load-state"><h2>Unable to load this player</h2><p>The saved player may be unavailable, or your session may need to be refreshed.</p><div className="play-empty-actions"><button className="button play-empty-action" disabled={isFetching} type="button" onClick={() => refetch()}>{isFetching ? 'Retrying…' : 'Try again'}</button><Link className="button play-empty-action" to="/char_list">Back to players</Link></div></section>;
  return <PlayInfo info={data} label="Player" />;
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
