import { createEmptyPlayer, type PlayerInfo } from '../components/player_info';
import { entityListResponse, entityResponse, playerSavePayload, saveResponse } from '../validation/character';
import { createCharacterResource } from './characterResource';

const resource = createCharacterResource<PlayerInfo>({
  kind: 'players',
  draftKey: 'playerDraft',
  empty: createEmptyPlayer,
  serialize: playerSavePayload,
  list: value => entityListResponse(value, 'players'),
  detail: value => entityResponse(value, 'players'),
  saved: value => saveResponse(value, 'players'),
});

export const {
  fetchList: fetchPlayers,
  fetchOne: fetchPlayer,
  fetchLocations: fetchPlayerLocations,
  save: savePlayer,
  deleteOne: deletePlayer,
  useList: usePlayersQuery,
  useDetail: usePlayerQuery,
  useEdit: useEditPlayerMutation,
  useDelete: useDeletePlayerMutation,
} = resource;
