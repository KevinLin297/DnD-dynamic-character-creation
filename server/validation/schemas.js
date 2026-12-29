import { recommendedSpellSlots } from '../services/spellSlots.ts';
import attacks from '../services/attacks.json' with { type: 'json' };
import { z } from 'zod';

export const LIMITS = Object.freeze({
  id: 128,
  shortText: 120,
  text: 500,
  locationText: 250,
  listItems: 20,
  locations: 50,
  statuses: 50,
  statusText: 160,
  items: 100,
  skills: 100,
  spellSlots: 99,
  hp: 500,
  imageBytes: 5 * 1024 * 1024,
});

export const NPC_TYPES = [
  'Non-Player Enemy',
  'Non-Player Neutral',
  'Non-Player Ally',
];

export const ITEM_TYPES = [
  'Weapon', 'Chestplate', 'Gauntlets', 'Leggings', 'Shield', 'Headwear', 'Footwear', 'Accessory', 'Tool', 'Consumable', 'Quest Item', 'Miscellaneous',
];
export const EQUIPMENT_SLOTS = ['main_hand', 'off_hand', 'chestplate', 'head', 'gauntlets', 'leggings', 'feet', 'accessory'];

const string = (max = LIMITS.shortText) => z.string().trim().max(max);
const id = z.string().trim().pipe(z.uuid());
const itemId = z.string().regex(/^[1-9]\d{0,18}$/).refine(value => value.length < 19 || (value.length === 19 && value <= '9223372036854775807'));
const score = z.number().int().min(0).max(20);
const hitPoints = z.number().int().min(0).max(LIMITS.hp);
const list = z.array(string()).max(LIMITS.listItems);
const modifier = z.number().int().min(-20).max(20);
export const modifiers = {
  str_modifier: modifier,
  dex_modifier: modifier,
  con_modifier: modifier,
  int_modifier: modifier,
  wis_modifier: modifier,
  cha_modifier: modifier,
};
const status = z.object({ name: string(LIMITS.statusText).min(1), ...modifiers }).strict();
const statuses = z.array(status).max(LIMITS.statuses);
const spellSlots = z.object(Object.fromEntries(
  Array.from({ length: 9 }, (_, index) => [String(index + 1), z.number().int().min(0).max(LIMITS.spellSlots)]),
)).strict();

const location = z.object({
  id: itemId.optional(),
  name: string(),
  relation: string(LIMITS.locationText),
  background: string(LIMITS.locationText),
}).strict();

const item = z.object({
  id: itemId.optional(),
  name: string().min(1),
  item_type: z.enum(ITEM_TYPES),
  description: string(LIMITS.text),
  quantity: z.number().int().min(1).max(99),
  ...modifiers,
  effectiveness: z.number().int().min(0).max(100),
}).strict();

const skill = z.object({
  id: itemId.optional(),
  name: string().min(1),
  description: string(LIMITS.text).min(1),
  ...modifiers,
}).strict();

const equippedItems = z.object(Object.fromEntries(EQUIPMENT_SLOTS.map((slot) => [slot, itemId.nullable()]))).strict();

const sharedInfo = {
  name: string(),
  gender: string(),
  physical_description: string(LIMITS.text),
  background: string(LIMITS.text),
  // Image values are issued by this API, but need to be sent back when saving an uploaded image.
  image_url: z.string().url().max(2048).or(z.literal('')),
  image_path: string(512),
  str: score,
  dex: score,
  con: score,
  int: score,
  wis: score,
  cha: score,
  current_hp: hitPoints,
  max_hp: hitPoints,
  level: score,
  alignment: string(),
  classes: list,
  titles: list,
  races: list,
  statuses,
  spell_slots: spellSlots,
  equipped_items: equippedItems,
  locations: z.array(location).max(LIMITS.locations),
  inventory: z.array(item).max(LIMITS.items),
  skills: z.array(skill).max(LIMITS.skills),
};

function checkIds(value, context) {
  for (const field of ['inventory','skills','locations']) {
    const ids = (value[field] ?? []).flatMap(entry => entry.id ? [entry.id] : []);
    if (new Set(ids).size !== ids.length) context.addIssue({code:'custom',path:[field],message:'Duplicate record ID.'});
  }
}
const checkSheet = (value, context) => {
  checkIds(value, context);
  const caps = recommendedSpellSlots(value);
  for (const [level, count] of Object.entries(value.spell_slots)) {
    if (count > caps[level]) context.addIssue({ code: 'custom', path: ['spell_slots', level], message: 'Spell slots exceed class and level capacity.' });
  }
  if (value.current_hp > value.max_hp) context.addIssue({ code: 'custom', path: ['current_hp'], message: 'Current HP cannot exceed Max HP' });
};
function sheetContract(npc, update) {
  return z.strictObject({
    ...sharedInfo,
    ...(npc && { type: z.enum(NPC_TYPES) }),
    ...(update ? { sheet_revision: z.uuid() } : { request_id: z.uuid().optional() }),
  }).superRefine(checkSheet);
}
const generationInfo = z.object({
  name: sharedInfo.name.optional(),
  gender: sharedInfo.gender.optional(),
  physical_description: sharedInfo.physical_description.optional(),
  background: sharedInfo.background.optional(),
  str: score.optional(), dex: score.optional(), con: score.optional(), int: score.optional(), wis: score.optional(), cha: score.optional(),
  max_hp: hitPoints.optional(), level: score.optional(), alignment: sharedInfo.alignment.optional(),
  classes: list.optional(), titles: list.optional(), races: list.optional(), locations: z.array(location).max(LIMITS.locations).optional(),
  inventory: z.array(item).max(LIMITS.items).optional(),
  statuses: z.array(status).max(LIMITS.statuses).optional(),
  skills: z.array(skill).max(LIMITS.skills).optional(),
}).strict();

const statsBody = z.object({
  stats: z.object({ str: score, dex: score, con: score, int: score, wis: score, cha: score }).strict(),
  ASbonuses: z.number().int().min(0).max(5),
  classes: list,
}).strict();

const noInput = z.object({}).strict();
const infoParams = z.object({ infoId: id }).strict();
const itemCopyParams = z.object({ itemId }).strict();
const locationCopyParams = z.object({ ownerKind: z.enum(['players', 'npcs']), locationId: itemId }).strict();
const actionAmount = z.number().int().min(1).max(LIMITS.hp);
const statusValue = string(LIMITS.statusText).min(1);
const spellLevel = z.enum(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
const attackFields = {
  attack: z.enum(Object.keys(attacks)).default('bow'),
  slot: spellLevel.optional(),
};
function validateAttack(value, context) {
  const profile = attacks[value.attack];
  if (Boolean(profile.spell) !== Boolean(value.slot)) {
    context.addIssue({ code: 'custom', message: 'Invalid spell slot for this attack.' });
  }
}
const playAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('death_save'), token: z.uuid().optional() }).strict(),
  z.object({ type: z.literal('damage'), amount: actionAmount }).strict(),
  z.object({ type: z.literal('heal'), amount: actionAmount }).strict(),
  z.object({ type: z.literal('add_status'), status }).strict(),
  z.object({ type: z.literal('remove_status'), status: statusValue }).strict(),
  z.object({ type: z.literal('equip_item'), slot: z.enum(EQUIPMENT_SLOTS), itemId }).strict(),
  z.object({ type: z.literal('unequip_item'), slot: z.enum(EQUIPMENT_SLOTS) }).strict(),
  z.object({ type: z.literal('use_spell_slot'), level: spellLevel }).strict(),
  z.object({ type: z.literal('restore_spell_slot'), level: spellLevel }).strict(),
  z.object({
    type: z.literal('deal_damage'),
    targetKind: z.enum(['players', 'npcs']),
    targetId: id,
    ...attackFields,
  }).strict().superRefine(validateAttack),
]);

const disposition = z.enum(['friendly','neutral','enemy']);

export const contracts = {
  encounter: { params: z.object({ sessionId: z.uuid() }).strict(), body: z.discriminatedUnion('type', [
    ...['start', 'next', 'finish', 'action', 'traverse'].map(type => z.object({ type: z.literal(type), token: z.uuid() }).strict()),
    z.object({
      type: z.literal('icon'), token: z.uuid(), targetId: z.uuid().nullable(),
      icon: z.enum(['default','shield','moon','star','zap','feather','eye','sun','heart']),
    }).strict(),
    z.object({ type: z.literal('pickup'), token: z.uuid(), cell: z.number().int().min(0).max(191) }).strict(),
    z.object({ type: z.literal('move'), token: z.uuid(), targetId: z.uuid(), cell: z.number().int().min(0).max(191) }).strict(),
    z.object({ type: z.literal('spawn'), token: z.uuid(), name: string().min(1), hp: actionAmount, disposition: disposition.optional() }).strict(),
    z.object({ type: z.literal('disposition'), token: z.uuid(), targetId: z.uuid(), disposition }).strict(),
    z.object({ type: z.literal('heal_npc'), token: z.uuid(), targetId: z.uuid(), amount: actionAmount }).strict(),
    z.object({ type: z.literal('import'), token: z.uuid(), npcId: z.uuid() }).strict(),
    z.object({ type: z.literal('damage'), token: z.uuid(), targetKind: z.enum(['players','npcs']), targetId: z.uuid(), actorId: z.uuid().optional(), ...attackFields }).strict().superRefine(validateAttack),
  ]) },
  none: { params: noInput, body: noInput },
  username: { params: noInput, body: z.strictObject({
    username: z.string().trim().min(1).max(32).regex(/^[^\p{Cc}]+$/u),
  }) },
  infoId: { params: infoParams, body: noInput },
  itemCopy: { params: itemCopyParams, body: noInput },
  locationCopy: { params: locationCopyParams, body: noInput },
  playAction: { params: infoParams, body: playAction },
  section: {
    params: infoParams,
    body: z.discriminatedUnion('section', ['background','inventory','locations','statuses','skills'].map(field =>
      z.strictObject({
        section: z.literal(field), sheet_revision: z.uuid(), [field]: sharedInfo[field],
        ...(field === 'inventory' && { equipped_items: equippedItems }),
      })
    )).superRefine(checkIds),
  },
  playerCreate: { params: noInput, body: sheetContract(false,false) },
  playerUpdate: { params: infoParams, body: sheetContract(false,true) },
  npcCreate: { params: noInput, body: sheetContract(true,false) },
  npcUpdate: { params: infoParams, body: sheetContract(true,true) },
  playerBackground: { params: noInput, body: generationInfo },
  npcBackground: { params: noInput, body: generationInfo.extend({ type: z.enum(NPC_TYPES).optional() }).strict() },
  stats: { params: noInput, body: statsBody },
  refreshImage: { params: noInput, body: z.strictObject({ path: z.string().min(1).max(512) }) },
  image: { params: noInput, body: noInput },
  sessionJoin: { params: noInput, body: z.object({ joinCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/), characterId: z.uuid() }).strict()},
  sessionId: { params: z.object({ sessionId: z.uuid() }).strict(), body: noInput },
};

export const imageMimeExtensions = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
});
