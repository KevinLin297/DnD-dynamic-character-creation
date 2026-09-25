import api from "../../api";
import type { EditableInfo, NpcInfo, PlayerInfo } from "../components/player_info";
import { normalizeNpc, normalizePlayer } from "../reducers/infoReducer";

export type InfoKind = "players" | "npcs";

export const GENERATION_UNAVAILABLE_MESSAGE = "AI generation is temporarily unavailable. Please try again later.";

export function generationFailureMessage(error: unknown, fallback: string): string {
  if (
    typeof error === "object"
    && error !== null
    && "response" in error
    && typeof error.response === "object"
    && error.response !== null
    && "status" in error.response
    && error.response.status === 503
  ) {
    return GENERATION_UNAVAILABLE_MESSAGE;
  }
  return fallback;
}

type GenerationWorkflowOptions = {
  info: EditableInfo;
  kind: InfoKind;
  imageGenerationEnabled: boolean;
  onSuccess: (info: EditableInfo) => void;
  onFailure: (message: string) => void;
};

export async function runGenerationWorkflow({
  info,
  kind,
  imageGenerationEnabled,
  onSuccess,
  onFailure,
}: GenerationWorkflowOptions): Promise<boolean> {
  const isNpc = kind === "npcs";
  let updatedInfo: EditableInfo = isNpc ? normalizeNpc(info) : normalizePlayer(info);

  if (
    updatedInfo.name === ""
    || updatedInfo.locations.length === 0
    || updatedInfo.background === ""
    || updatedInfo.titles.length === 0
    || updatedInfo.races.length === 0
    || updatedInfo.gender === ""
    || updatedInfo.alignment === ""
    || updatedInfo.classes.length === 0
  ) {
    try {
      updatedInfo = isNpc
        ? await generate_npc_background(normalizeNpc(updatedInfo))
        : await generate_player_background(normalizePlayer(updatedInfo));
    } catch (error) {
      console.error("Error generating character:", error);
      onFailure(generationFailureMessage(error, "Failed to generate character. Please try again."));
      return false;
    }
  }

  if (
    updatedInfo.str === 0
    || updatedInfo.dex === 0
    || updatedInfo.con === 0
    || updatedInfo.int === 0
    || updatedInfo.wis === 0
    || updatedInfo.cha === 0
    || updatedInfo.hp === 0
  ) {
    try {
      updatedInfo = await generate_stats(updatedInfo, kind);
    } catch (error) {
      console.error("Error generating character:", error);
      onFailure(generationFailureMessage(error, "Failed to generate character. Please try again."));
      return false;
    }
  }

  if (updatedInfo.image_url === "" && imageGenerationEnabled) {
    try {
      updatedInfo = await generate_appearance(updatedInfo, kind);
    } catch (error) {
      console.error("Error generating character:", error);
      onFailure(generationFailureMessage(error, "Failed to generate character appearance. Please try again."));
      return false;
    }
  }

  onSuccess(updatedInfo);
  return true;
}

export async function generate_stats<T extends EditableInfo>(info: T, kind: InfoKind): Promise<T> {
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
    const response = await api.post(`/api/${kind}/generation/stats`, {
      stats: { str: updated.str, dex: updated.dex, con: updated.con, int: updated.int, wis: updated.wis, cha: updated.cha },
      ASbonuses: bonuses,
      classes: updated.classes,
    });
    Object.assign(updated, response.data);
  }
  return updated;
}

export async function generate_player_background(info: PlayerInfo): Promise<PlayerInfo> {
  const { data } = await api.post("/api/players/generation/background", info);
  const playerData = { ...data };
  delete playerData.type;
  return { ...info, ...playerData };
}

export async function generate_npc_background(info: NpcInfo): Promise<NpcInfo> {
  const { data } = await api.post("/api/npcs/generation/background", info);
  return { ...info, ...data };
}

export async function generate_appearance<T extends EditableInfo>(info: T, kind: InfoKind): Promise<T> {
  const response = await api.post(`/api/${kind}/generation/appearance`, info);
  return { ...info, image_url: response.data.imageUrl };
}
