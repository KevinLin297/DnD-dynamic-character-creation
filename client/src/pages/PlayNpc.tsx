import { useParams } from 'react-router-dom';
import PlayInfo from '../components/PlayInfo';
import LoadingModal from '../components/loading_modal';
import { useNpcQuery } from '../hooks/useNpcs';

export default function PlayNpc() {
  const { infoId = '' } = useParams();
  const { data, isLoading, isError } = useNpcQuery(infoId);
  if (isLoading) return <LoadingModal isOpen description="Loading NPC..." />;
  if (isError || !data) return <p className="empty-message">Unable to load this NPC.</p>;
  return <PlayInfo info={data} label="NPC" />;
}
