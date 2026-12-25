import { recommendedSpellSlots } from '../components/spellSlots';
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
  normalizeItem,
  normalizeLocation,
  normalizeSkill,
  normalizeStatus,
  normalizeNpcDraft,
  normalizePlayerDraft,
  VALIDATION_LIMITS,
} from '../validation/character';

export const normalizePlayer = normalizePlayerDraft;
export const normalizeNpc = normalizeNpcDraft;
export function sanitizePlayerForStorage(info: PlayerInfo): PlayerInfo { return draftForStorage(info, 'players'); }
export function sanitizeNpcForStorage(info: NpcInfo): NpcInfo { return draftForStorage(info, 'npcs'); }

type CommonAction = Exclude<PlayerAction | NpcAction, { type: "REPLACE" } | { type: "RESET" }>;

function reduceCommon<T extends EditableInfo>(state: T, action: CommonAction): T {
  if ((action.type === 'SET_FIELD' && action.field === 'level') ||
      ((action.type === 'ADD_LIST_ITEM' || action.type === 'REMOVE_LIST_ITEM') && action.field === 'classes')) {
    const next = changeField(state, action);
    if (state.level === next.level && state.classes === next.classes) return state;
    return { ...next, spell_slots: recommendedSpellSlots(next) };
  }
  return changeField(state, action);
}

function changeField<T extends EditableInfo>(state: T, action: CommonAction): T {
  switch (action.type) {
    case "SET_FIELD":
      return { ...state, [action.field]: action.value };
    case "SET_ABILITY":
      return { ...state, [action.ability]: action.value };
    case "ADD_LIST_ITEM": {
      const value = action.value.trim();
      const limit = 20;
      if (!value || state[action.field].includes(value) || state[action.field].length >= limit) return state;
      return { ...state, [action.field]: [...state[action.field], value] };
    }
    case "REMOVE_LIST_ITEM":
      return { ...state, [action.field]: state[action.field].filter((_, index) => index !== action.index) };
    case "ADD_STATUS": {
      const status = normalizeStatus(action.status);
      if (!status.name || state.statuses.length >= VALIDATION_LIMITS.statuses || state.statuses.some((entry) => entry.name.toLocaleLowerCase() === status.name.toLocaleLowerCase())) return state;
      return { ...state, statuses: [...state.statuses, status] };
    }
    case "REMOVE_STATUS":
      return { ...state, statuses: state.statuses.filter((status) => status.clientId !== action.clientId) };
    case "SET_SPELL_SLOT":
      return { ...state, spell_slots: { ...state.spell_slots, [action.level]: Math.min(recommendedSpellSlots(state)[action.level], Math.max(0, Math.trunc(action.value))) } };
    case "ADD_LOCATION":
      if (state.locations.length >= 50) return state;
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
    case "ADD_ITEM":
      if (state.inventory.length >= VALIDATION_LIMITS.items) return state;
      return { ...state, inventory: [...state.inventory, normalizeItem(action.item)] };
    case "UPDATE_ITEM": {
      const nextItem = normalizeItem(action.item);
      return { ...state, inventory: state.inventory.map((item) => item.clientId === nextItem.clientId ? nextItem : item) };
    }
    case "REMOVE_ITEM":
      return { ...state, inventory: state.inventory.filter((item) => item.clientId !== action.clientId) };
    case "ADD_SKILL":
      if (state.skills.length >= VALIDATION_LIMITS.skills) return state;
      return { ...state, skills: [...state.skills, normalizeSkill(action.skill)] };
    case "REMOVE_SKILL":
      return { ...state, skills: state.skills.filter((skill) => skill.clientId !== action.clientId) };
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
