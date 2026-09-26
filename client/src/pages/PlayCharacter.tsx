import { useParams } from 'react-router-dom';
import PlayInfo from '../components/PlayInfo';
import LoadingModal from '../components/loading_modal';
import { usePlayerQuery } from '../hooks/usePlayers';

export default function PlayCharacter() {
  const { infoId = '' } = useParams();
  const { data, isLoading, isError } = usePlayerQuery(infoId);
  if (isLoading) return <LoadingModal isOpen description="Loading player..." />;
  if (isError || !data) return <p className="empty-message">Unable to load this player.</p>;
  return <PlayInfo info={data} label="Player" />;
}
