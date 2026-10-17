import {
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
  type PlayState,
  type Skill,
  type StatusEffect,
  spellLevels,
} from '../components/player_info';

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
const abilityNames = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

function clientId() {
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
    clientId: location.clientId || clientId(),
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
    clientId: item.clientId || clientId(),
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
    clientId: skill.clientId || clientId(),
    name: text(skill.name),
    description: text(skill.description, VALIDATION_LIMITS.text),
    ...normalized,
  };
}

function normalizeModifiers(value: Partial<Record<`${typeof abilityNames[number]}_modifier`, unknown>>) {
  return Object.fromEntries(abilityNames.map((ability) => {
    const parsed = Number(value[`${ability}_modifier`]);
    return [`${ability}_modifier`, Number.isInteger(parsed) ? Math.max(-VALIDATION_LIMITS.modifier, Math.min(VALIDATION_LIMITS.modifier, parsed)) : 0];
  })) as Pick<Skill, `${typeof abilityNames[number]}_modifier`>;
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
  for (const ability of abilityNames) next[ability] = score(source[ability]);
  next.max_hp = hitPoints(source.max_hp ?? legacy.hp);
  next.current_hp = Math.min(next.max_hp, hitPoints(source.current_hp ?? legacy.hp ?? source.max_hp));
  next.level = score(source.level);
  const slots = source.spell_slots && typeof source.spell_slots === 'object' ? source.spell_slots : {};
  next.spell_slots = Object.fromEntries(spellLevels.map((level) => {
    const parsed = Number((slots as Record<string, unknown>)[level]);
    return [level, Number.isInteger(parsed) ? Math.max(0, Math.min(VALIDATION_LIMITS.spellSlots, parsed)) : 0];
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
  if (kind === 'players') delete (payload as { type?: unknown }).type;
  return payload;
}

export function playerSavePayload(info: PlayerInfo) { return savePayload(info, 'players'); }
export function npcSavePayload(info: NpcInfo) { return savePayload(info, 'npcs'); }

export function generationPayload<T extends EditableInfo>(info: T, kind: 'players' | 'npcs') {
  const payload = savePayload(info, kind);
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
    stats: Object.fromEntries(abilityNames.map((ability) => [ability, normalized[ability]])) as Record<string, number>,
    ASbonuses: normalized.level > 19 ? 5 : normalized.level > 16 ? 4 : normalized.level > 12 ? 3 : normalized.level > 8 ? 2 : normalized.level > 4 ? 1 : 0,
    classes: normalized.classes,
  };
}

export function draftForStorage<T extends EditableInfo>(info: T, kind: 'players' | 'npcs'): T {
  const normalized = (kind === 'players' ? normalizePlayerDraft(info as PlayerInfo) : normalizeNpcDraft(info as NpcInfo)) as T;
  return normalized.image_url.startsWith('blob:') ? { ...normalized, image_url: '', image_path: '' } : normalized;
}

export function copyInfoDraft<T extends EditableInfo>(info: T, kind: 'players' | 'npcs'): T {
  const normalized = (kind === 'players' ? normalizePlayerDraft(info as PlayerInfo) : normalizeNpcDraft(info as NpcInfo)) as T;
  return {
    ...normalized,
    id: '0',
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

function infoRecord(value: unknown, kind: 'players' | 'npcs', label: string) {
  const data = record(value, label);
  const numeric = ['str', 'dex', 'con', 'int', 'wis', 'cha', 'level'];
  const strings = ['id', 'name', 'gender', 'physical_description', 'background', 'image_url', 'image_path', 'alignment'];
  if (kind === 'npcs') strings.push('type');
  if (numeric.some((field) => field in data && (!Number.isInteger(data[field]) || Number(data[field]) < 0 || Number(data[field]) > 20))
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
  return entries.map((entry) => kind === 'players'
    ? normalizePlayerDraft(infoRecord(entry, kind, `${kind} list`) as Partial<PlayerInfo>)
    : normalizeNpcDraft(infoRecord(entry, kind, `${kind} list`) as Partial<NpcInfo>));
}

export function locationsResponse(value: unknown): InfoLocation[] {
  const data = record(value, 'locations');
  if (!Array.isArray(data.locations)) throw new Error('The server returned an invalid locations response.');
  return data.locations.map((entry) => {
    const location = record(entry, 'locations');
    if ((location.id !== undefined && typeof location.id !== 'string' && typeof location.id !== 'number')
      || typeof location.name !== 'string' || typeof location.relation !== 'string' || typeof location.background !== 'string') {
      throw new Error('The server returned an invalid locations response.');
    }
    return normalizeLocation(location as Partial<InfoLocation>);
  });
}

export function saveResponse(value: unknown, kind: 'players'): PlayerInfo;
export function saveResponse(value: unknown, kind: 'npcs'): NpcInfo;
export function saveResponse(value: unknown, kind: 'players' | 'npcs'): EditableInfo {
  const data = record(value, `${kind} save`);
  const singular = kind === 'players' ? 'player' : 'npc';
  if (!(singular in data)) throw new Error(`The server returned an invalid ${kind} save response.`);
  const entity = infoRecord(data[singular], kind, `${kind} save`);
  return kind === 'players' ? normalizePlayerDraft(entity as Partial<PlayerInfo>) : normalizeNpcDraft(entity as Partial<NpcInfo>);
}

export function copyLocationResponse(value: unknown): InfoLocation {
  const data = record(value, 'location copy');
  const location = record(data.location, 'location copy');
  if ((location.id !== undefined && typeof location.id !== 'string' && typeof location.id !== 'number')
    || typeof location.name !== 'string' || typeof location.relation !== 'string' || typeof location.background !== 'string') {
    throw new Error('The server returned an invalid location copy response.');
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
  const modifierFields = abilityNames.map((ability) => `${ability}_modifier`);
  return typeof entry.name !== 'string' || entry.name.length < 1 || entry.name.length > VALIDATION_LIMITS.statusText
    || (requireDescription && (typeof entry.description !== 'string' || entry.description.length < 1 || entry.description.length > VALIDATION_LIMITS.text))
    || modifierFields.some((field) => !Number.isInteger(entry[field]) || Number(entry[field]) < -VALIDATION_LIMITS.modifier || Number(entry[field]) > VALIDATION_LIMITS.modifier);
}

function invalidItem(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return true;
  const entry = value as Record<string, unknown>;
  const modifierFields = abilityNames.map((ability) => `${ability}_modifier`);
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
    return itemId !== null && typeof itemId !== 'string' && typeof itemId !== 'number';
  });
}

export function entityResponse(value: unknown, kind: 'players'): PlayerInfo;
export function entityResponse(value: unknown, kind: 'npcs'): NpcInfo;
export function entityResponse(value: unknown, kind: 'players' | 'npcs'): EditableInfo {
  const data = record(value, `${kind} detail`);
  const singular = kind === 'players' ? 'player' : 'npc';
  if (!(singular in data)) throw new Error(`The server returned an invalid ${kind} detail response.`);
  const entity = infoRecord(data[singular], kind, `${kind} detail`);
  return kind === 'players' ? normalizePlayerDraft(entity as Partial<PlayerInfo>) : normalizeNpcDraft(entity as Partial<NpcInfo>);
}

function playState(value: unknown, label: string): PlayState {
  const data = record(value, label);
  if ((data.kind !== 'players' && data.kind !== 'npcs') || (typeof data.id !== 'string' && typeof data.id !== 'number')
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
    max_hp: Number(data.max_hp),
    statuses: (data.statuses as StatusEffect[]).map(normalizeStatus),
    spell_slots: { ...(data.spell_slots as PlayState['spell_slots']) },
    equipped_items: Object.fromEntries(equipmentSlots.map((slot) => [slot, (data.equipped_items as Record<string, unknown>)[slot] === null ? null : String((data.equipped_items as Record<string, unknown>)[slot])])) as PlayState['equipped_items'],
  };
}

export function playActionResponse(value: unknown): { actor: PlayState; target?: PlayState } {
  const data = record(value, 'play action');
  if (!('actor' in data) || Object.keys(data).some((key) => key !== 'actor' && key !== 'target')) {
    throw new Error('The server returned an invalid play action response.');
  }
  return {
    actor: playState(data.actor, 'play action actor'),
    ...('target' in data ? { target: playState(data.target, 'play action target') } : {}),
  };
}

export function backgroundResponse(value: unknown, kind: 'players'): Partial<PlayerInfo>;
export function backgroundResponse(value: unknown, kind: 'npcs'): Partial<NpcInfo>;
export function backgroundResponse(value: unknown, kind: 'players' | 'npcs'): Partial<EditableInfo> {
  const data = infoRecord(value, kind, `${kind} background`);
  const fields = ['name', 'gender', 'physical_description', 'background', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'max_hp', 'level', 'alignment', 'classes', 'titles', 'races', 'locations', 'inventory', 'statuses', 'skills', ...(kind === 'npcs' ? ['type'] : [])];
  return Object.fromEntries(fields.filter((field) => field in data).map((field) => [field, data[field]])) as Partial<EditableInfo>;
}

export function statsResponse(value: unknown): Pick<EditableInfo, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'> {
  const data = record(value, 'stats');
  for (const ability of abilityNames) {
    if (!Number.isInteger(data[ability]) || Number(data[ability]) < 0 || Number(data[ability]) > 20) throw new Error('The server returned an invalid stats response.');
  }
  return Object.fromEntries(abilityNames.map((ability) => [ability, data[ability]])) as Pick<EditableInfo, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'>;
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
