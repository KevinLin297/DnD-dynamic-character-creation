import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { EditableInfo } from './player_info';
import PlayInfo from './PlayInfo';
import LoadingModal from './loading_modal';

type Props = {
  label: 'NPC' | 'Player';
  query: UseQueryResult<EditableInfo>;
  listPath: string;
};

export default function CharacterPlayView({ label, query, listPath }: Props) {
  const { data, isLoading, isError, isFetching, refetch } = query;
  const noun = label === 'Player' ? 'player' : label;
  if (isLoading) return <LoadingModal isOpen description={`Loading ${noun}...`} />;
  if (isError || !data) {
    return (
      <section className="play-empty-state play-load-state">
        <h2>Unable to load this {noun}</h2>
        <p>The saved {noun} may be unavailable, or your session may need to be refreshed.</p>
        <div className="play-empty-actions">
          <button className="button play-empty-action" disabled={isFetching} type="button" onClick={() => refetch()}>
            {isFetching ? 'Retrying...' : 'Try again'}
          </button>
          <Link className="button play-empty-action" to={listPath}>Back to {noun}s</Link>
        </div>
      </section>
    );
  }
  return <PlayInfo info={data} label={label} />;
}
