import { createEmptyNpc, type NpcInfo } from '../components/player_info';
import { entityListResponse, entityResponse, npcSavePayload, saveResponse } from '../validation/character';
import { createCharacterResource } from './characterResource';

const resource = createCharacterResource<NpcInfo>({
  kind: 'npcs',
  draftKey: 'npcDraft',
  empty: createEmptyNpc,
  serialize: npcSavePayload,
  list: value => entityListResponse(value, 'npcs'),
  detail: value => entityResponse(value, 'npcs'),
  saved: value => saveResponse(value, 'npcs'),
});

export const {
  fetchList: fetchNpcs,
  fetchOne: fetchNpc,
  fetchLocations: fetchNpcLocations,
  save: saveNpc,
  deleteOne: deleteNpc,
  removeFromList: removeNpcFromList,
  clearMatchingDraft: clearMatchingNpcDraft,
  useList: useNpcsQuery,
  useDetail: useNpcQuery,
  useEdit: useEditNpcMutation,
  useDelete: useDeleteNpcMutation,
} = resource;
