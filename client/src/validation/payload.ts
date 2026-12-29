import { abilities, abilityBonusPoints, type EditableInfo, type InfoLocation, type InventoryItem, type NpcInfo, type PlayerInfo, type Skill, type StatusEffect } from '../domain/character';
import { normalizeModifiers, normalizeNpcDraft, normalizePlayerDraft } from './draft';

function serializableLocation(location: InfoLocation) {
  return { ...(location.id && location.id !== '0' ? { id: String(location.id) } : {}), name: location.name, relation: location.relation, background: location.background };
}

function serializableItem(item: InventoryItem) {
  const values = { ...item };
  delete (values as Partial<InventoryItem>).clientId;
  if (!values.id || values.id === '0') delete (values as { id?: string }).id;
  return values;
}

function serializableSkill(skill: Skill) {
  return {
    ...(skill.id && skill.id !== '0' ? { id: String(skill.id) } : {}),
    name: skill.name,
    description: skill.description,
    ...normalizeModifiers(skill),
  };
}

function serializableStatus(status: StatusEffect) {
  return { name: status.name, ...normalizeModifiers(status) };
}

function savePayload<T extends EditableInfo>(info: T, kind: 'players' | 'npcs') {
  const normalized = kind === 'players' ? normalizePlayerDraft(info as PlayerInfo) : normalizeNpcDraft(info as NpcInfo);
  const payload = {
    ...normalized,
    locations: normalized.locations.map(serializableLocation),
    inventory: normalized.inventory.map(serializableItem),
    skills: normalized.skills.map(serializableSkill),
    statuses: normalized.statuses.map(serializableStatus),
  };
  delete (payload as { id?: unknown }).id;
  delete payload.death_saves;
  delete payload.effectsGenerated;
  if (normalized.id === '0') delete payload.sheet_revision;
  else delete payload.request_id;
  if (kind === 'players') delete (payload as { type?: unknown }).type;
  return payload;
}

export function playerSavePayload(info: PlayerInfo) { return savePayload(info, 'players'); }
export function npcSavePayload(info: NpcInfo) { return savePayload(info, 'npcs'); }

export function generationPayload<T extends EditableInfo>(info: T, kind: 'players' | 'npcs') {
  const payload = savePayload(info, kind);
  delete payload.sheet_revision;
  delete payload.request_id;
  delete (payload as { image_url?: unknown }).image_url;
  delete (payload as { image_path?: unknown }).image_path;
  delete (payload as { current_hp?: unknown }).current_hp;
  delete (payload as { spell_slots?: unknown }).spell_slots;
  delete (payload as { equipped_items?: unknown }).equipped_items;
  return payload;
}

export function statsGenerationPayload(info: EditableInfo) {
  const normalized = 'type' in info ? normalizeNpcDraft(info) : normalizePlayerDraft(info);
  return {
    stats: Object.fromEntries(abilities.map((ability) => [ability, normalized[ability]])) as Record<string, number>,
    ASbonuses: Math.max(0, abilityBonusPoints(normalized.level)
      - abilities.reduce((spent, key) => spent + Math.max(0, normalized[key] - 18), 0)),
    classes: normalized.classes,
  };
}
