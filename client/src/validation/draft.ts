import { recommendedSpellSlots } from '../components/spellSlots';
import {
  abilities,
  createEmptyNpc,
  createEmptyPlayer,
  equipmentSlots,
  itemTypeOptions,
  npcTypeOptions,
  type EditableInfo,
  type InfoLocation,
  type InventoryItem,
  type NpcInfo,
  type PlayerInfo,
  type Skill,
  type StatusEffect,
  spellLevels,
} from '../domain/character';

export const VALIDATION_LIMITS = Object.freeze({
  text: 500,
  locationText: 250,
  shortText: 120,
  hp: 500,
  spellSlots: 99,
  statuses: 50,
  statusText: 160,
  items: 100,
  skills: 100,
  modifier: 20,
  effectiveness: 100,
  imageBytes: 5 * 1024 * 1024,
});

export function parseEffectivenessInput(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= VALIDATION_LIMITS.effectiveness ? parsed : null;
}

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export function clientId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function text(value: unknown, max: number = VALIDATION_LIMITS.shortText) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function score(value: unknown) {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? Math.max(0, Math.min(20, parsed)) : 0;
}

function hitPoints(value: unknown) {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? Math.max(0, Math.min(VALIDATION_LIMITS.hp, parsed)) : 0;
}

export function normalizeLocation(location: Partial<InfoLocation> = {}): InfoLocation {
  return {
    id: location.id ? String(location.id) : '',
    clientId: location.id ? 'location:' + location.id : location.clientId || clientId(),
    name: text(location.name),
    relation: text(location.relation, VALIDATION_LIMITS.locationText),
    background: text(location.background, VALIDATION_LIMITS.locationText),
  };
}

export function normalizeItem(item: Partial<InventoryItem> = {}): InventoryItem {
  const bounded = (value: unknown, min: number, max: number) => {
    const parsed = Number(value);
    return Number.isInteger(parsed) ? Math.max(min, Math.min(max, parsed)) : 0;
  };
  return {
    id: item.id ? String(item.id) : '',
    clientId: item.id ? 'item:' + item.id : item.clientId || clientId(),
    name: text(item.name),
    item_type: item.item_type === ('Armor' as InventoryItem['item_type'])
      ? 'Chestplate'
      : itemTypeOptions.includes(item.item_type as InventoryItem['item_type']) ? item.item_type as InventoryItem['item_type'] : 'Miscellaneous',
    description: text(item.description, VALIDATION_LIMITS.text),
    quantity: bounded(item.quantity ?? 1, 1, 99),
    str_modifier: bounded(item.str_modifier, -VALIDATION_LIMITS.modifier, VALIDATION_LIMITS.modifier),
    dex_modifier: bounded(item.dex_modifier, -VALIDATION_LIMITS.modifier, VALIDATION_LIMITS.modifier),
    con_modifier: bounded(item.con_modifier, -VALIDATION_LIMITS.modifier, VALIDATION_LIMITS.modifier),
    int_modifier: bounded(item.int_modifier, -VALIDATION_LIMITS.modifier, VALIDATION_LIMITS.modifier),
    wis_modifier: bounded(item.wis_modifier, -VALIDATION_LIMITS.modifier, VALIDATION_LIMITS.modifier),
    cha_modifier: bounded(item.cha_modifier, -VALIDATION_LIMITS.modifier, VALIDATION_LIMITS.modifier),
    effectiveness: bounded(item.effectiveness, 0, VALIDATION_LIMITS.effectiveness),
  };
}

export function normalizeSkill(skill: Partial<Skill> = {}): Skill {
  const normalized = normalizeModifiers(skill);
  return {
    id: skill.id ? String(skill.id) : '',
    clientId: skill.id ? 'skill:' + skill.id : skill.clientId || clientId(),
    name: text(skill.name),
    description: text(skill.description, VALIDATION_LIMITS.text),
    ...normalized,
  };
}

export function normalizeModifiers(value: Partial<Record<`${typeof abilities[number]}_modifier`, unknown>>) {
  return Object.fromEntries(abilities.map((ability) => {
    const parsed = Number(value[`${ability}_modifier`]);
    return [`${ability}_modifier`, Number.isInteger(parsed) ? Math.max(-VALIDATION_LIMITS.modifier, Math.min(VALIDATION_LIMITS.modifier, parsed)) : 0];
  })) as Pick<Skill, `${typeof abilities[number]}_modifier`>;
}

export function normalizeStatus(status: Partial<StatusEffect> | string = {}): StatusEffect {
  const source = typeof status === 'string' ? { name: status } : status;
  return {
    clientId: source.clientId || clientId(),
    name: text(source.name, VALIDATION_LIMITS.statusText),
    ...normalizeModifiers(source),
  };
}

function normalizeShared<T extends EditableInfo>(info: Partial<T> | null | undefined, empty: T): T {
  const source: Partial<T> = info || {};
  const legacy = source as Partial<T> & { hp?: unknown };
  const next = {
    ...empty,
    id: source.id ? String(source.id) : '0',
    ...(source.sheet_revision && { sheet_revision: source.sheet_revision }),
    ...(source.request_id && { request_id: source.request_id }),
    ...(source.effectsGenerated && { effectsGenerated: true }),
    ...(Array.isArray(source.death_saves) && { death_saves: source.death_saves }),
    name: text(source.name), gender: text(source.gender), alignment: text(source.alignment),
    physical_description: text(source.physical_description, VALIDATION_LIMITS.text),
    background: text(source.background, VALIDATION_LIMITS.text),
    image_url: text(source.image_url, 2048), image_path: text(source.image_path, 512),
    classes: Array.isArray(source.classes) ? source.classes.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, 20) : [],
    titles: Array.isArray(source.titles) ? source.titles.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, 20) : [],
    races: Array.isArray(source.races) ? source.races.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, 20) : [],
    statuses: Array.isArray(source.statuses) ? source.statuses.map((item) => normalizeStatus(item as StatusEffect | string)).filter((item) => item.name.trim().length > 0).slice(0, VALIDATION_LIMITS.statuses) : [],
    locations: Array.isArray(source.locations) ? source.locations.map((item) => normalizeLocation(item || {})).slice(0, 50) : [],
    inventory: Array.isArray(source.inventory) ? source.inventory.map((item) => normalizeItem(item || {})).slice(0, VALIDATION_LIMITS.items) : [],
    skills: Array.isArray(source.skills) ? source.skills.map((skill) => normalizeSkill(skill || {})).slice(0, VALIDATION_LIMITS.skills) : [],
    equipped_items: Object.fromEntries(equipmentSlots.map((slot) => {
      const legacyEquipment = source.equipped_items as Record<string, string | null | undefined> | undefined;
      const value = slot === 'chestplate' ? source.equipped_items?.[slot] ?? legacyEquipment?.armor : source.equipped_items?.[slot];
      return [slot, value === null || value === undefined || value === '' ? null : String(value)];
    })),
  } as T;
  for (const ability of abilities) next[ability] = score(source[ability]);
  next.max_hp = hitPoints(source.max_hp ?? legacy.hp);
  next.current_hp = Math.min(next.max_hp, hitPoints(source.current_hp ?? legacy.hp ?? source.max_hp));
  next.level = score(source.level);
  const capacity = recommendedSpellSlots(next);
  const slots = source.spell_slots && typeof source.spell_slots === 'object' ? source.spell_slots : {};
  next.spell_slots = Object.fromEntries(spellLevels.map((level) => {
    const parsed = Number((slots as Record<string, unknown>)[level]);
    return [level, Number.isInteger(parsed) ? Math.max(0, Math.min(capacity[level], parsed)) : 0];
  })) as T['spell_slots'];
  return next;
}

export function normalizePlayerDraft(info?: Partial<PlayerInfo> | null): PlayerInfo {
  const player = { ...(info || {}) } as Partial<PlayerInfo> & { type?: unknown };
  delete player.type;
  return normalizeShared(player, createEmptyPlayer());
}

export function normalizeNpcDraft(info?: Partial<NpcInfo> | null): NpcInfo {
  const npc = normalizeShared(info, createEmptyNpc());
  const type = info?.type;
  return { ...npc, type: npcTypeOptions.includes(type as NpcInfo['type']) ? type as NpcInfo['type'] : 'Non-Player Neutral' };
}

export function draftForStorage<T extends EditableInfo>(info: T, kind: 'players' | 'npcs'): T {
  const normalized = (kind === 'players' ? normalizePlayerDraft(info as PlayerInfo) : normalizeNpcDraft(info as NpcInfo)) as T;
  return normalized.image_url.startsWith('blob:') ? { ...normalized, image_url: '', image_path: '' } : { ...normalized, image_url: '' };
}

export function copyInfoDraft<T extends EditableInfo>(info: T, kind: 'players' | 'npcs'): T {
  const normalized = (kind === 'players' ? normalizePlayerDraft(info as PlayerInfo) : normalizeNpcDraft(info as NpcInfo)) as T;
  return {
    ...normalized,
    id: '0',
    sheet_revision: undefined,
    request_id: undefined,
    equipped_items: Object.fromEntries(equipmentSlots.map((slot) => [slot, null])) as T['equipped_items'],
    locations: normalized.locations.map((location) => normalizeLocation({ ...location, id: '', clientId: '' })),
    inventory: normalized.inventory.map((item) => normalizeItem({ ...item, id: '', clientId: '' })),
    skills: normalized.skills.map((skill) => normalizeSkill({ ...skill, id: '', clientId: '' })),
    statuses: normalized.statuses.map((status) => normalizeStatus({ ...status, clientId: '' })),
  };
}

export function imageFileError(file: File | null | undefined): string | null {
  if (!file) return 'Please select an image file.';
  if (!imageTypes.has(file.type)) return 'Image must be a JPEG, PNG, GIF, or WebP file.';
  if (file.size === 0 || file.size > VALIDATION_LIMITS.imageBytes) return 'Image must be between 1 byte and 5 MiB.';
  return null;
}

export function locationError(location: Pick<InfoLocation, 'name' | 'relation' | 'background'>): string | null {
  if (!location.name.trim() || !location.relation.trim() || !location.background.trim()) return 'All location fields are required.';
  if (location.name.length > VALIDATION_LIMITS.shortText || location.relation.length > VALIDATION_LIMITS.locationText || location.background.length > VALIDATION_LIMITS.locationText) return 'Location fields exceed their character limits.';
  return null;
}

export function itemError(item: InventoryItem): string | null {
  if (!item.name.trim() || !item.item_type.trim()) return 'Item name and type are required.';
  if (item.name.length > VALIDATION_LIMITS.shortText || item.item_type.length > VALIDATION_LIMITS.shortText || item.description.length > VALIDATION_LIMITS.text) return 'Item fields exceed their character limits.';
  if (!itemTypeOptions.includes(item.item_type) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) return 'Choose a valid item type and quantity from 1 to 99.';
  return null;
}

export function skillError(skill: Pick<Skill, 'name' | 'description'>): string | null {
  if (!skill.name.trim() || !skill.description.trim()) return 'Skill name and description are required.';
  if (skill.name.length > VALIDATION_LIMITS.shortText || skill.description.length > VALIDATION_LIMITS.text) return 'Skill fields exceed their character limits.';
  return null;
}
