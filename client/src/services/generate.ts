import { abilities } from '../components/player_info';
import validChar from '../validation/validChar';
import api from "../api";
import type { EditableInfo, NpcInfo, PlayerInfo } from "../components/player_info";
import { rollCharacterHitPoints } from '../components/characterRolls';
import { recommendedSpellSlots } from '../components/spellSlots';
import { backgroundResponse, generationPayload, statsGenerationPayload, statsResponse } from '../validation/character';

export type InfoKind = "players" | "npcs";

export type GenerationResult<T extends EditableInfo> = {
  info: T;
};

export const GENERATION_UNAVAILABLE_MESSAGE = "AI generation is temporarily unavailable. Please try again later.";

const generatedGenders = ['male', 'female', 'non-binary'] as const;
const generatedAlignments = [
  'lawful good', 'neutral good', 'chaotic good',
  'lawful neutral', 'true neutral', 'chaotic neutral',
  'lawful evil', 'neutral evil', 'chaotic evil',
] as const;

function randomChoice<T>(values: readonly T[]): T {
  return values[Math.floor(Math.random() * values.length)];
}

function formGender(value: string): (typeof generatedGenders)[number] | null {
  const normalized = value.trim().toLowerCase().replace(/[ _]/g, '-');
  if (normalized === 'nonbinary' || normalized === 'non-binary' || normalized.includes('non-binary')) return 'non-binary';
  if (normalized === 'female' || normalized.includes('woman')) return 'female';
  if (normalized === 'male' || normalized.includes('man')) return 'male';
  return generatedGenders.includes(normalized as (typeof generatedGenders)[number]) ? normalized as (typeof generatedGenders)[number] : null;
}

function formAlignment(value: string): (typeof generatedAlignments)[number] | null {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  return generatedAlignments.includes(normalized as (typeof generatedAlignments)[number]) ? normalized as (typeof generatedAlignments)[number] : null;
}

function ensureGeneratedIdentity<T extends EditableInfo>(info: T): T {
  return {
    ...info,
    gender: formGender(info.gender) || randomChoice(generatedGenders),
    alignment: formAlignment(info.alignment) || randomChoice(generatedAlignments),
  };
}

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

type GenerationWorkflowOptions = {
  info: EditableInfo;
  kind: InfoKind;
  onSuccess: (info: EditableInfo) => void;
  onFailure: (message: string) => void;
};

export async function runGenerationWorkflow({
  info,
  kind,
  onSuccess,
  onFailure,
}: GenerationWorkflowOptions): Promise<boolean> {
  try {
    const result = await complete_character_generation(info, kind);
    onSuccess(result.info);
    return true;
  } catch (error) {
    onFailure(generationFailureMessage(error, "Failed to generate character. Please try again."));
    return false;
  }
}

export async function generate_stats<T extends EditableInfo>(
  info: T,
  kind: InfoKind,
): Promise<GenerationResult<T>> {
  const updated = {
    ...info,
    classes: [...info.classes],
    titles: [...info.titles],
    races: [...info.races],
    locations: [...info.locations],
  };

  for (const stat of abilities) {
    if (updated[stat] <= 3) updated[stat] = Math.floor(Math.random() * 14) + 4;
  }
  if (updated.level === 0) updated.level = Math.max(1, updated.classes.length);

  if (updated.max_hp === 0 && updated.level > 0) {
    const hitPoints = rollCharacterHitPoints(updated.classes, updated.level, updated.con);
    updated.max_hp = hitPoints.maxHp;
    updated.current_hp = hitPoints.maxHp;
  }

  const payload = statsGenerationPayload(updated);
  if (payload.ASbonuses > 0) {
    const response = await api.post(`/api/${kind}/generation/stats`, payload);
    Object.assign(updated, statsResponse(response.data));
  }
  return { info: updated };
}

export async function generate_player_background(info: PlayerInfo): Promise<GenerationResult<PlayerInfo>> {
  const { data } = await api.post("/api/players/generation/background", generationPayload(info, 'players'));
  const playerData = backgroundResponse(data, 'players');
  return { info: { ...info, ...playerData } };
}

export async function generate_npc_background(info: NpcInfo): Promise<GenerationResult<NpcInfo>> {
  const { data } = await api.post("/api/npcs/generation/background", generationPayload(info, 'npcs'));
  return { info: { ...info, ...backgroundResponse(data, 'npcs') } };
}

export class CharacterGenerationError extends Error {
  readonly stage: "background" | "stats";

  constructor(stage: "background" | "stats", options: ErrorOptions) {
    super(`Character generation failed during ${stage}`, options);
    this.stage = stage;
  }
}

export async function complete_character_generation<T extends EditableInfo>(
  info: T,
  kind: InfoKind,
): Promise<GenerationResult<T>> {
  let updated = structuredClone(info);

  if (updated.name === '' || updated.locations.length === 0 || updated.inventory.length === 0 || updated.background === '' || updated.titles.length === 0
    || updated.races.length === 0 || updated.gender === '' || updated.alignment === '' || updated.classes.length === 0
    || !updated.physical_description.trim()
    || (!updated.effectsGenerated && (!updated.statuses.length || !updated.skills.length))) {
    try {
      const result = kind === 'npcs'
        ? await generate_npc_background(updated as NpcInfo)
        : await generate_player_background(updated as PlayerInfo);
      updated = { ...result.info, effectsGenerated: true } as T;
    } catch (error) {
      throw new CharacterGenerationError('background', { cause: error });
    }
  }

  if (!updated.level) updated.level = Math.max(1, updated.classes.length);
  if (abilities.some(key => updated[key] === 0) || updated.max_hp === 0) {
    try {
      const result = await generate_stats(updated, kind);
      updated = result.info;
    } catch (error) {
      throw new CharacterGenerationError('stats', { cause: error });
    }
  }

  const validation = validChar(updated, kind === 'npcs' ? updated.max_hp : null, updated.level, updated.classes);
  if (validation !== 'valid') throw new CharacterGenerationError('stats', { cause: new Error(validation) });
  return {
    info: ensureGeneratedIdentity({ ...updated, spell_slots: recommendedSpellSlots(updated) }),
  };
}
