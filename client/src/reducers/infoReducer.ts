import {
  createEmptyNpc,
  createEmptyPlayer,
  type EditableInfo,
  type NpcAction,
  type NpcInfo,
  type PlayerAction,
  type PlayerInfo,
} from "../components/player_info";
import {
  draftForStorage,
  normalizeLocation,
  normalizeNpcDraft,
  normalizePlayerDraft,
} from '../validation/character';

export const normalizePlayer = normalizePlayerDraft;
export const normalizeNpc = normalizeNpcDraft;
export function sanitizePlayerForStorage(info: PlayerInfo): PlayerInfo { return draftForStorage(info, 'players'); }
export function sanitizeNpcForStorage(info: NpcInfo): NpcInfo { return draftForStorage(info, 'npcs'); }

type CommonAction = Exclude<PlayerAction | NpcAction, { type: "REPLACE" } | { type: "RESET" }>;

function reduceCommon<T extends EditableInfo>(state: T, action: CommonAction): T {
  switch (action.type) {
    case "SET_FIELD":
      return { ...state, [action.field]: action.value };
    case "SET_ABILITY":
      return { ...state, [action.ability]: action.value };
    case "ADD_LIST_ITEM": {
      const value = action.value.trim();
      if (!value || state[action.field].includes(value)) return state;
      return { ...state, [action.field]: [...state[action.field], value] };
    }
    case "REMOVE_LIST_ITEM":
      return { ...state, [action.field]: state[action.field].filter((_, index) => index !== action.index) };
    case "ADD_LOCATION":
      return { ...state, locations: [...state.locations, normalizeLocation(action.location)] };
    case "UPDATE_LOCATION": {
      const nextLocation = normalizeLocation(action.location);
      return {
        ...state,
        locations: state.locations.map((location) =>
          location.clientId === nextLocation.clientId ? nextLocation : location,
        ),
      };
    }
    case "REMOVE_LOCATION":
      return { ...state, locations: state.locations.filter((location) => location.clientId !== action.clientId) };
  }
}

export function playerReducer(state: PlayerInfo, action: PlayerAction): PlayerInfo {
  if (action.type === "REPLACE") return normalizePlayer(action.info);
  if (action.type === "RESET") return createEmptyPlayer();
  return reduceCommon(state, action);
}

export function npcReducer(state: NpcInfo, action: NpcAction): NpcInfo {
  if (action.type === "REPLACE") return normalizeNpc(action.info);
  if (action.type === "RESET") return createEmptyNpc();
  return reduceCommon(state, action);
}
