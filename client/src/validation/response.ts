import {
  abilities, createEmptyNpc, createEmptyPlayer, equipmentSlots, itemTypeOptions, npcTypeOptions, spellLevels,
  type EditableInfo, type InfoLocation, type InventoryItem, type NpcInfo, type PlayerInfo, type PlayState, type StatusEffect,
} from '../domain/character';
import { normalizeItem, normalizeLocation, normalizeNpcDraft, normalizePlayerDraft, normalizeStatus, VALIDATION_LIMITS } from './draft';

export function imageUploadResponse(value: unknown): { imageUrl: string; imagePath: string } {
  const data = value as { imageUrl?: unknown; imagePath?: unknown };
  if (typeof data?.imageUrl !== 'string' || !data.imageUrl || data.imageUrl.length > 2048 || typeof data.imagePath !== 'string' || !data.imagePath || data.imagePath.length > 512) {
    throw new Error('The server returned an invalid image upload response.');
  }
  return { imageUrl: data.imageUrl, imagePath: data.imagePath };
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`The server returned an invalid ${label} response.`);
  return value as Record<string, unknown>;
}

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

function validChildId(value: unknown) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0;
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value)
    && (value.length < 19 || value <= '9223372036854775807');
}

function invalidSaves(value: unknown) {
  return value !== undefined && (!Array.isArray(value) || value.length > 6 ||
    value.some(roll => !Number.isInteger(roll) || roll < 0 || roll > 20));
}

function infoRecord(value: unknown, kind: 'players' | 'npcs', label: string) {
  const data = record(value, label);
  const numeric = [...abilities, 'level'];
  const strings = ['id', 'name', 'gender', 'physical_description', 'background', 'image_url', 'image_path', 'alignment'];
  if (kind === 'npcs') strings.push('type');
  if (invalidSaves(data.death_saves) || numeric.some((field) => field in data && (!Number.isInteger(data[field]) || Number(data[field]) < 0 || Number(data[field]) > 20))
    || ['current_hp', 'max_hp'].some((field) => field in data && (!Number.isInteger(data[field]) || Number(data[field]) < 0 || Number(data[field]) > VALIDATION_LIMITS.hp))
    || strings.some((field) => field in data && typeof data[field] !== 'string')
    || ['classes', 'titles', 'races'].some((field) => field in data && (!Array.isArray(data[field]) || data[field].some((item) => typeof item !== 'string')))
    || ('statuses' in data && (!Array.isArray(data.statuses) || data.statuses.some((status) => invalidEffect(status, false))))
    || ('equipped_items' in data && invalidEquipment(data.equipped_items))
    || ('spell_slots' in data && (!data.spell_slots || typeof data.spell_slots !== 'object' || Array.isArray(data.spell_slots)
      || Object.keys(data.spell_slots).length !== spellLevels.length
      || spellLevels.some((level) => {
        const value = (data.spell_slots as Record<string, unknown>)[level];
        return !Number.isInteger(value) || Number(value) < 0 || Number(value) > VALIDATION_LIMITS.spellSlots;
      })))
    || ('locations' in data && (!Array.isArray(data.locations) || data.locations.some((location) => {
      if (!location || typeof location !== 'object' || Array.isArray(location)) return true;
      const entry = location as Record<string, unknown>;
      return typeof entry.name !== 'string' || typeof entry.relation !== 'string' || typeof entry.background !== 'string';
    })))
    || ('inventory' in data && (!Array.isArray(data.inventory) || data.inventory.some(invalidItem)))
    || ('skills' in data && (!Array.isArray(data.skills) || data.skills.some((skill) => {
      if (!skill || typeof skill !== 'object' || Array.isArray(skill)) return true;
      return invalidEffect(skill, true);
    })))) {
    throw new Error(`The server returned an invalid ${label} response.`);
  }
  if (kind === 'npcs' && data.type !== undefined && !npcTypeOptions.includes(data.type as NpcInfo['type'])) throw new Error(`The server returned an invalid ${label} response.`);
  if ('current_hp' in data && 'max_hp' in data && Number(data.current_hp) > Number(data.max_hp)) throw new Error(`The server returned an invalid ${label} response.`);
  return data;
}

export function entityListResponse(value: unknown, kind: 'players'): PlayerInfo[];
export function entityListResponse(value: unknown, kind: 'npcs'): NpcInfo[];
export function entityListResponse(value: unknown, kind: 'players' | 'npcs'): EditableInfo[] {
  const data = record(value, `${kind} list`);
  const entries = data[kind];
  if (!Array.isArray(entries)) throw new Error(`The server returned an invalid ${kind} list response.`);
  return entries.map(entry => {
    const summary = infoRecord(entry, kind, kind + ' list');
    if (!uuid.test(String(summary.id)) || typeof summary.name !== 'string' ||
        (kind === 'npcs' && !summary.type)) throw new Error('The server returned an invalid ' + kind + ' list response.');
    return kind === 'players' ? normalizePlayerDraft(summary) : normalizeNpcDraft(summary);
  });
}

export function locationsResponse(value: unknown): InfoLocation[] {
  const data = record(value, 'locations');
  if (!Array.isArray(data.locations)) throw new Error('The server returned an invalid locations response.');
  return data.locations.map(entry => locationResponse(entry, 'locations'));
}

function characterResponse(value: unknown, kind: 'players' | 'npcs', operation: 'save' | 'detail') {
  const label = kind + ' ' + operation;
  const data = record(value, label);
  const singular = kind === 'players' ? 'player' : 'npc';
  if (!(singular in data)) throw new Error(`The server returned an invalid ${label} response.`);
  const entity = infoRecord(data[singular], kind, label);
  const required = Object.keys(kind === 'players' ? createEmptyPlayer() : createEmptyNpc());
  if (!uuid.test(String(entity.id)) || !uuid.test(String(entity.sheet_revision))
    || required.some(key => !(key in entity)) || (kind === 'players' && 'type' in entity)
    || (entity.locations as unknown[]).length > 50
    || (entity.inventory as unknown[]).length > VALIDATION_LIMITS.items
    || (entity.skills as unknown[]).length > VALIDATION_LIMITS.skills
    || ['locations','inventory','skills'].some(field => {
      const ids = (entity[field] as {id: unknown}[]).map(row => row.id);
      return ids.some(id => !validChildId(id)) || new Set(ids.map(String)).size !== ids.length;
    })) throw new Error('The server returned an invalid ' + label + ' response.');
  return kind === 'players' ? normalizePlayerDraft(entity as Partial<PlayerInfo>) : normalizeNpcDraft(entity as Partial<NpcInfo>);
}

export function saveResponse(value: unknown, kind: 'players'): PlayerInfo;
export function saveResponse(value: unknown, kind: 'npcs'): NpcInfo;
export function saveResponse(value: unknown, kind: 'players' | 'npcs'): EditableInfo {
  return characterResponse(value, kind, 'save');
}

export function copyLocationResponse(value: unknown): InfoLocation {
  const data = record(value, 'location copy');
  return locationResponse(data.location, 'location copy');
}

function locationResponse(value: unknown, label: string) {
  const location = record(value, label);
  if ((location.id !== undefined && typeof location.id !== 'string' && typeof location.id !== 'number')
    || typeof location.name !== 'string' || typeof location.relation !== 'string' || typeof location.background !== 'string') {
    throw new Error(`The server returned an invalid ${label} response.`);
  }
  return normalizeLocation(location as Partial<InfoLocation>);
}

export function copyItemResponse(value: unknown): InventoryItem {
  const data = record(value, 'item copy');
  if (invalidItem(data.item)) throw new Error('The server returned an invalid item copy response.');
  return normalizeItem(data.item as Partial<InventoryItem>);
}

function invalidEffect(value: unknown, requireDescription: boolean) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
  const entry = value as Record<string, unknown>;
  const modifierFields = abilities.map((ability) => `${ability}_modifier`);
  return typeof entry.name !== 'string' || entry.name.length < 1 || entry.name.length > VALIDATION_LIMITS.statusText
    || (requireDescription && (typeof entry.description !== 'string' || entry.description.length < 1 || entry.description.length > VALIDATION_LIMITS.text))
    || modifierFields.some((field) => !Number.isInteger(entry[field]) || Number(entry[field]) < -VALIDATION_LIMITS.modifier || Number(entry[field]) > VALIDATION_LIMITS.modifier);
}

function invalidItem(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
  const entry = value as Record<string, unknown>;
  const modifierFields = abilities.map((ability) => `${ability}_modifier`);
  return (entry.id !== undefined && typeof entry.id !== 'string' && typeof entry.id !== 'number')
    || typeof entry.name !== 'string' || !itemTypeOptions.includes(entry.item_type as InventoryItem['item_type'])
    || typeof entry.description !== 'string' || entry.description.length > VALIDATION_LIMITS.text
    || !Number.isInteger(entry.quantity) || Number(entry.quantity) < 1 || Number(entry.quantity) > 99
    || modifierFields.some((field) => !Number.isInteger(entry[field]) || Number(entry[field]) < -VALIDATION_LIMITS.modifier || Number(entry[field]) > VALIDATION_LIMITS.modifier)
    || !Number.isInteger(entry.effectiveness) || Number(entry.effectiveness) < 0 || Number(entry.effectiveness) > VALIDATION_LIMITS.effectiveness;
}

function invalidEquipment(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
  const equipment = value as Record<string, unknown>;
  return Object.keys(equipment).length !== equipmentSlots.length || equipmentSlots.some((slot) => {
    const itemId = equipment[slot];
    return itemId !== null && !validChildId(itemId);
  });
}

export function entityResponse(value: unknown, kind: 'players'): PlayerInfo;
export function entityResponse(value: unknown, kind: 'npcs'): NpcInfo;
export function entityResponse(value: unknown, kind: 'players' | 'npcs'): EditableInfo {
  return characterResponse(value, kind, 'detail');
}

function playState(value: unknown, label: string): PlayState {
  const data = record(value, label);
  if (invalidSaves(data.death_saves) || (data.kind !== 'players' && data.kind !== 'npcs') || (typeof data.id !== 'string' && typeof data.id !== 'number')
    || !Number.isInteger(data.current_hp) || Number(data.current_hp) < 0 || Number(data.current_hp) > VALIDATION_LIMITS.hp
    || !Number.isInteger(data.max_hp) || Number(data.max_hp) < 0 || Number(data.max_hp) > VALIDATION_LIMITS.hp
    || Number(data.current_hp) > Number(data.max_hp)
    || !Array.isArray(data.statuses) || data.statuses.length > VALIDATION_LIMITS.statuses
    || data.statuses.some((status) => invalidEffect(status, false))
    || invalidEquipment(data.equipped_items)
    || !data.spell_slots || typeof data.spell_slots !== 'object' || Array.isArray(data.spell_slots)
    || Object.keys(data.spell_slots).length !== spellLevels.length
    || spellLevels.some((level) => {
      const count = (data.spell_slots as Record<string, unknown>)[level];
      return !Number.isInteger(count) || Number(count) < 0 || Number(count) > VALIDATION_LIMITS.spellSlots;
    })) {
    throw new Error(`The server returned an invalid ${label} response.`);
  }
  return {
    kind: data.kind,
    id: String(data.id),
    current_hp: Number(data.current_hp),
    ...(Array.isArray(data.death_saves) && { death_saves: data.death_saves }),
    max_hp: Number(data.max_hp),
    statuses: (data.statuses as StatusEffect[]).map(normalizeStatus),
    spell_slots: { ...(data.spell_slots as PlayState['spell_slots']) },
    equipped_items: Object.fromEntries(equipmentSlots.map((slot) => [slot, (data.equipped_items as Record<string, unknown>)[slot] === null ? null : String((data.equipped_items as Record<string, unknown>)[slot])])) as PlayState['equipped_items'],
  };
}

export function playActionResponse(value: unknown): { actor: PlayState; target?: PlayState; roll?: number } {
  const data = record(value, 'play action');
  if (!('actor' in data) || Object.keys(data).some((key) => key !== 'actor' && key !== 'target' && key !== 'roll')) {
    throw new Error('The server returned an invalid play action response.');
  }
  return {
    ...(typeof data.roll === 'number' && { roll: data.roll }),
    actor: playState(data.actor, 'play action actor'),
    ...('target' in data ? { target: playState(data.target, 'play action target') } : {}),
  };
}

export function backgroundResponse(value: unknown, kind: 'players'): Partial<PlayerInfo>;
export function backgroundResponse(value: unknown, kind: 'npcs'): Partial<NpcInfo>;
export function backgroundResponse(value: unknown, kind: 'players' | 'npcs'): Partial<EditableInfo> {
  const data = infoRecord(value, kind, `${kind} background`);
  const fields = ['name', 'gender', 'physical_description', 'background', ...abilities, 'max_hp', 'level', 'alignment', 'classes', 'titles', 'races', 'locations', 'inventory', 'statuses', 'skills', ...(kind === 'npcs' ? ['type'] : [])];
  return Object.fromEntries(fields.filter((field) => field in data).map((field) => [field, data[field]])) as Partial<EditableInfo>;
}

export function statsResponse(value: unknown): Pick<EditableInfo, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'> {
  const data = record(value, 'stats');
  for (const ability of abilities) {
    if (!Number.isInteger(data[ability]) || Number(data[ability]) < 0 || Number(data[ability]) > 20) throw new Error('The server returned an invalid stats response.');
  }
  return Object.fromEntries(abilities.map((ability) => [ability, data[ability]])) as Pick<EditableInfo, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'>;
}
