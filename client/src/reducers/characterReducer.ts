import {
  createEmptyChar,
  type CharacterAction,
  type CharacterInfo,
  type CharacterLocation,
} from "../components/character_info";

const textFields: (keyof CharacterInfo)[] = [
  "id",
  "name",
  "gender",
  "type",
  "physical_description",
  "background",
  "image_url",
  "image_path",
  "alignment",
];

function makeClientId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizeLocation(location: Partial<CharacterLocation>): CharacterLocation {
  return {
    id: location.id ? String(location.id) : "",
    clientId: location.clientId || makeClientId(),
    name: location.name || "",
    relation: location.relation || "",
    background: location.background || "",
  };
}

export function normalizeCharacter(character: Partial<CharacterInfo> | null | undefined): CharacterInfo {
  const empty = createEmptyChar();
  const next: CharacterInfo = {
    ...empty,
    ...(character || {}),
    classes: Array.isArray(character?.classes) ? character.classes.filter(Boolean) : [],
    titles: Array.isArray(character?.titles) ? character.titles.filter(Boolean) : [],
    races: Array.isArray(character?.races) ? character.races.filter(Boolean) : [],
    locations: Array.isArray(character?.locations)
      ? character.locations.map((location) => normalizeLocation(location || {}))
      : [],
  };

  for (const field of textFields) {
    next[field] = String(next[field] || "") as never;
  }

  next.str = Number(next.str) || 0;
  next.dex = Number(next.dex) || 0;
  next.con = Number(next.con) || 0;
  next.int = Number(next.int) || 0;
  next.wis = Number(next.wis) || 0;
  next.cha = Number(next.cha) || 0;
  next.hp = Number(next.hp) || 0;
  next.level = Number(next.level) || 0;

  if (!next.id) {
    next.id = "0";
  }

  return next;
}

export function sanitizeCharacterForStorage(character: CharacterInfo): CharacterInfo {
  const sanitized = normalizeCharacter(character);

  if (sanitized.image_url.startsWith("blob:")) {
    sanitized.image_url = "";
    sanitized.image_path = "";
  }

  return sanitized;
}

export function characterReducer(state: CharacterInfo, action: CharacterAction): CharacterInfo {
  switch (action.type) {
    case "SET_FIELD": {
      return {
        ...state,
        [action.field]: action.value,
      };
    }
    case "SET_ABILITY": {
      return {
        ...state,
        [action.ability]: action.value,
      };
    }
    case "ADD_LIST_ITEM": {
      const value = action.value.trim();
      if (!value || state[action.field].includes(value)) {
        return state;
      }

      return {
        ...state,
        [action.field]: [...state[action.field], value],
      };
    }
    case "REMOVE_LIST_ITEM": {
      return {
        ...state,
        [action.field]: state[action.field].filter((_, index) => index !== action.index),
      };
    }
    case "ADD_LOCATION": {
      return {
        ...state,
        locations: [...state.locations, normalizeLocation(action.location)],
      };
    }
    case "UPDATE_LOCATION": {
      const nextLocation = normalizeLocation(action.location);
      return {
        ...state,
        locations: state.locations.map((location) =>
          location.clientId === nextLocation.clientId ? nextLocation : location,
        ),
      };
    }
    case "REMOVE_LOCATION": {
      return {
        ...state,
        locations: state.locations.filter((location) => location.clientId !== action.clientId),
      };
    }
    case "REPLACE": {
      return normalizeCharacter(action.character);
    }
    case "RESET": {
      return createEmptyChar();
    }
    default: {
      return state;
    }
  }
}
