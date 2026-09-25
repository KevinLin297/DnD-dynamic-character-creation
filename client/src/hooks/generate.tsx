import api from "../../api";
import type { EditableInfo, NpcInfo, PlayerInfo } from "../components/player_info";
import axios from "axios";
import { copyCharacterInfo, createPlaceholderCharacter } from "../data/placeholderCharacter";
import { backgroundResponse, generationPayload, imageUploadResponse, statsGenerationPayload, statsResponse } from '../validation/character';

export type InfoKind = "players" | "npcs";

export type GenerationResult<T extends EditableInfo> = {
  info: T;
  usedFallback: boolean;
};

export const GENERATION_UNAVAILABLE_MESSAGE = "AI generation is temporarily unavailable. Please try again later.";
export const PLACEHOLDER_DISCLOSURE = "AI generation is temporarily unavailable. A placeholder character was used.";

export function generationFailureMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    if (
      "response" in error
      && typeof error.response === "object"
      && error.response !== null
      && "status" in error.response
      && error.response.status === 503
    ) {
      return GENERATION_UNAVAILABLE_MESSAGE;
    }
    if ("cause" in error && generationFailureMessage(error.cause, fallback) === GENERATION_UNAVAILABLE_MESSAGE) {
      return GENERATION_UNAVAILABLE_MESSAGE;
    }
  }
  return fallback;
}

function fallbackFor503<T extends EditableInfo>(error: unknown, info: T, kind: InfoKind): GenerationResult<T> {
  if (!axios.isAxiosError(error) || error.response?.status !== 503) throw error;
  return {
    info: createPlaceholderCharacter(info, kind) as T,
    usedFallback: true,
  };
}

type GenerationWorkflowOptions = {
  info: EditableInfo;
  kind: InfoKind;
  imageGenerationEnabled: boolean;
  onSuccess: (info: EditableInfo, usedFallback: boolean) => void;
  onFailure: (message: string) => void;
};

export async function runGenerationWorkflow({
  info,
  kind,
  imageGenerationEnabled,
  onSuccess,
  onFailure,
}: GenerationWorkflowOptions): Promise<boolean> {
  try {
    const result = await complete_character_generation(info, kind, imageGenerationEnabled);
    onSuccess(result.info, result.usedFallback);
    return true;
  } catch (error) {
    console.error("Error generating character:", error);
    const fallback = error instanceof CharacterGenerationError && error.stage === "appearance"
      ? "Failed to generate character appearance. Please try again."
      : "Failed to generate character. Please try again.";
    onFailure(generationFailureMessage(error, fallback));
    return false;
  }
}

export async function generate_stats<T extends EditableInfo>(
  info: T,
  kind: InfoKind,
  fallbackInfo: T = info,
): Promise<GenerationResult<T>> {
  const updated = {
    ...info,
    classes: [...info.classes],
    titles: [...info.titles],
    races: [...info.races],
    locations: [...info.locations],
  };

  for (const stat of ["str", "dex", "con", "int", "wis", "cha"] as const) {
    if (updated[stat] <= 3) updated[stat] = Math.floor(Math.random() * 14) + 4;
  }
  if (updated.level === 0) updated.level = updated.classes.length > 1 ? 2 : 1;

  const bonuses = updated.level > 19 ? 5 : updated.level > 16 ? 4 : updated.level > 12 ? 3 : updated.level > 8 ? 2 : updated.level > 4 ? 1 : 0;
  const constitutionBonus = Math.floor((updated.con - 10) / 2);
  if (updated.hp === 0 && updated.level > 0) {
    const hitDie = updated.classes.includes("Barbarian") ? 12
      : updated.classes.some((entry) => ["Fighter", "Paladin", "Ranger"].includes(entry)) ? 10
        : updated.classes.some((entry) => ["Cleric", "Druid", "Monk", "Rogue", "Warlock"].includes(entry)) ? 8 : 6;
    updated.hp = hitDie + constitutionBonus;
    for (let level = 1; level < updated.level; level += 1) {
      updated.hp += Math.floor(Math.random() * hitDie) + 1 + constitutionBonus;
    }
  }

  if (bonuses > 0) {
    try {
      const response = await api.post(`/api/${kind}/generation/stats`, statsGenerationPayload(updated));
      Object.assign(updated, statsResponse(response.data));
    } catch (error) {
      return fallbackFor503(error, fallbackInfo, kind);
    }
  }
  return { info: updated, usedFallback: false };
}

export async function generate_player_background(info: PlayerInfo): Promise<GenerationResult<PlayerInfo>> {
  try {
    const { data } = await api.post("/api/players/generation/background", generationPayload(info, 'players'));
    const playerData = backgroundResponse(data, 'players');
    return { info: { ...info, ...playerData }, usedFallback: false };
  } catch (error) {
    return fallbackFor503(error, info, "players");
  }
}

export async function generate_npc_background(info: NpcInfo): Promise<GenerationResult<NpcInfo>> {
  try {
    const { data } = await api.post("/api/npcs/generation/background", generationPayload(info, 'npcs'));
    return { info: { ...info, ...backgroundResponse(data, 'npcs') }, usedFallback: false };
  } catch (error) {
    return fallbackFor503(error, info, "npcs");
  }
}

export async function generate_appearance<T extends EditableInfo>(
  info: T,
  kind: InfoKind,
  fallbackInfo: T = info,
): Promise<GenerationResult<T>> {
  try {
    const response = await api.post(`/api/${kind}/generation/appearance`, generationPayload(info, kind));
    const image = imageUploadResponse(response.data);
    return { info: { ...info, image_url: image.imageUrl, image_path: image.imagePath }, usedFallback: false };
  } catch (error) {
    return fallbackFor503(error, fallbackInfo, kind);
  }
}

export class CharacterGenerationError extends Error {
  readonly stage: "background" | "stats" | "appearance";

  constructor(stage: "background" | "stats" | "appearance", options: ErrorOptions) {
    super(`Character generation failed during ${stage}`, options);
    this.stage = stage;
  }
}

export async function complete_character_generation<T extends EditableInfo>(
  info: T,
  kind: InfoKind,
  imageGenerationEnabled: boolean,
): Promise<GenerationResult<T>> {
  const original = copyCharacterInfo(info);
  let updated = copyCharacterInfo(original);

  if (updated.name === '' || updated.locations.length === 0 || updated.background === '' || updated.titles.length === 0
    || updated.races.length === 0 || updated.gender === '' || updated.alignment === '' || updated.classes.length === 0) {
    try {
      const result = kind === 'npcs'
        ? await generate_npc_background(updated as NpcInfo)
        : await generate_player_background(updated as PlayerInfo);
      if (result.usedFallback) return result as GenerationResult<T>;
      updated = result.info as T;
    } catch (error) {
      throw new CharacterGenerationError('background', { cause: error });
    }
  }

  if (updated.str === 0 || updated.dex === 0 || updated.con === 0 || updated.int === 0 || updated.wis === 0
    || updated.cha === 0 || updated.hp === 0) {
    try {
      const result = await generate_stats(updated, kind, original);
      if (result.usedFallback) return result;
      updated = result.info;
    } catch (error) {
      throw new CharacterGenerationError('stats', { cause: error });
    }
  }

  if (updated.image_url === '' && imageGenerationEnabled) {
    try {
      return await generate_appearance(updated, kind, original);
    } catch (error) {
      throw new CharacterGenerationError('appearance', { cause: error });
    }
  }

  return { info: updated, usedFallback: false };
}
