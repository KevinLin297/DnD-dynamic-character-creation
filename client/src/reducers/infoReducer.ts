import {
  createEmptyNpc,
  createEmptyPlayer,
  npcTypeOptions,
  type EditableInfo,
  type InfoLocation,
  type NpcAction,
  type NpcInfo,
  type PlayerAction,
  type PlayerInfo,
} from "../components/player_info";

const textFields = [
  "id",
  "name",
  "gender",
  "physical_description",
  "background",
  "image_url",
  "image_path",
  "alignment",
] as const;

function makeClientId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizeLocation(location: Partial<InfoLocation>): InfoLocation {
  return {
    id: location.id ? String(location.id) : "",
    clientId: location.clientId || makeClientId(),
    name: location.name || "",
    relation: location.relation || "",
    background: location.background || "",
  };
}

function normalizeShared<T extends EditableInfo>(info: Partial<T> | null | undefined, empty: T): T {
  const next = {
    ...empty,
    ...(info || {}),
    classes: Array.isArray(info?.classes) ? info.classes.filter(Boolean) : [],
    titles: Array.isArray(info?.titles) ? info.titles.filter(Boolean) : [],
    races: Array.isArray(info?.races) ? info.races.filter(Boolean) : [],
    locations: Array.isArray(info?.locations)
      ? info.locations.map((location) => normalizeLocation(location || {}))
      : [],
  } as T;

  for (const field of textFields) {
    next[field] = String(next[field] || "") as T[typeof field];
  }

  for (const ability of ["str", "dex", "con", "int", "wis", "cha"] as const) {
    next[ability] = Number(next[ability]) || 0;
  }
  next.hp = Number(next.hp) || 0;
  next.level = Number(next.level) || 0;
  if (!next.id) next.id = "0";
  return next;
}

export function normalizePlayer(info?: Partial<PlayerInfo> | null): PlayerInfo {
  const withoutType = { ...(info || {}) } as Partial<PlayerInfo> & { type?: unknown };
  delete withoutType.type;
  return normalizeShared(withoutType, createEmptyPlayer());
}

export function normalizeNpc(info?: Partial<NpcInfo> | null): NpcInfo {
  const next = normalizeShared(info, createEmptyNpc());
  if (!npcTypeOptions.includes(next.type)) next.type = "Non-Player Neutral";
  return next;
}

export function sanitizePlayerForStorage(info: PlayerInfo): PlayerInfo {
  return sanitizeInfo(normalizePlayer(info));
}

export function sanitizeNpcForStorage(info: NpcInfo): NpcInfo {
  return sanitizeInfo(normalizeNpc(info));
}

function sanitizeInfo<T extends EditableInfo>(info: T): T {
  const sanitized = { ...info };
  if (sanitized.image_url.startsWith("blob:")) {
    sanitized.image_url = "";
    sanitized.image_path = "";
  }
  return sanitized;
}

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
