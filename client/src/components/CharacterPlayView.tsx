import type { UseQueryResult } from '@tanstack/react-query';
import DeathSaves from './DeathSaves';
import { FaSkull } from 'react-icons/fa';
import { Link, useNavigate } from 'react-router-dom';
import type { EditableInfo } from './player_info';
import PlayInfo from './PlayInfo';
import LoadingModal from './loading_modal';

type Props = {
  label: 'NPC' | 'Player';
  query: UseQueryResult<EditableInfo>;
  listPath: string;
};

export default function CharacterPlayView({ label, query, listPath }: Props) {
  const navigate = useNavigate();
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
  if (!data.current_hp && data.max_hp > 0) {
    return label === 'Player' ? <DeathSaves info={data} close={() => navigate(listPath)} />
      : <section className="play-empty-state"><h2><FaSkull /> {data.name} · Corpse</h2><Link to={listPath}>Back to NPCs</Link></section>;
  }
  return <PlayInfo info={data} label={label} />;
}
