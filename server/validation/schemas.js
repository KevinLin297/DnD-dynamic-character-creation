import { z } from 'zod';

export const LIMITS = Object.freeze({
  id: 128,
  shortText: 120,
  text: 500,
  locationText: 250,
  listItems: 20,
  locations: 50,
  statuses: 50,
  items: 100,
  spellSlots: 99,
  hp: 500,
  imageBytes: 5 * 1024 * 1024,
});

export const NPC_TYPES = [
  'Non-Player Enemy',
  'Non-Player Neutral',
  'Non-Player Ally',
];

const string = (max = LIMITS.shortText) => z.string().trim().max(max);
const id = string(LIMITS.id).min(1);
const score = z.number().int().min(0).max(20);
const hitPoints = z.number().int().min(0).max(LIMITS.hp);
const list = z.array(string()).max(LIMITS.listItems);
const statuses = z.array(string().min(1)).max(LIMITS.statuses);
const spellSlots = z.object(Object.fromEntries(
  Array.from({ length: 9 }, (_, index) => [String(index + 1), z.number().int().min(0).max(LIMITS.spellSlots)]),
)).strict();

const location = z.object({
  id: id.optional(),
  name: string(),
  relation: string(LIMITS.locationText),
  background: string(LIMITS.locationText),
}).strict();

const modifier = z.number().int().min(-20).max(20);
const itemId = z.string().regex(/^\d+$/).max(LIMITS.id);
const item = z.object({
  id: itemId.optional(),
  name: string().min(1),
  item_type: string().min(1),
  str_modifier: modifier,
  dex_modifier: modifier,
  con_modifier: modifier,
  int_modifier: modifier,
  wis_modifier: modifier,
  cha_modifier: modifier,
  effectiveness: z.number().int().min(0).max(100),
}).strict();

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
  locations: z.array(location).max(LIMITS.locations),
  inventory: z.array(item).max(LIMITS.items),
};

const validHp = (value, context) => {
  if (value.current_hp > value.max_hp) context.addIssue({ code: 'custom', path: ['current_hp'], message: 'Current HP cannot exceed Max HP' });
};
const writableInfo = z.object(sharedInfo).strict().superRefine(validHp);
const writableNpcInfo = z.object({ ...sharedInfo, type: z.enum(NPC_TYPES) }).strict().superRefine(validHp);
const generationInfo = z.object({
  name: sharedInfo.name.optional(),
  gender: sharedInfo.gender.optional(),
  physical_description: sharedInfo.physical_description.optional(),
  background: sharedInfo.background.optional(),
  str: score.optional(), dex: score.optional(), con: score.optional(), int: score.optional(), wis: score.optional(), cha: score.optional(),
  max_hp: hitPoints.optional(), level: score.optional(), alignment: sharedInfo.alignment.optional(),
  classes: list.optional(), titles: list.optional(), races: list.optional(), locations: z.array(location).max(LIMITS.locations).optional(),
}).strict();

const statsBody = z.object({
  stats: z.object({ str: score, dex: score, con: score, int: score, wis: score, cha: score }).strict(),
  ASbonuses: z.number().int().min(0).max(5),
  classes: list,
}).strict();

const noInput = z.object({}).strict();
const infoParams = z.object({ infoId: id }).strict();

export const contracts = {
  none: { params: noInput, body: noInput },
  infoId: { params: infoParams, body: noInput },
  playerCreate: { params: noInput, body: writableInfo },
  playerUpdate: { params: infoParams, body: writableInfo },
  npcCreate: { params: noInput, body: writableNpcInfo },
  npcUpdate: { params: infoParams, body: writableNpcInfo },
  playerBackground: { params: noInput, body: generationInfo },
  npcBackground: { params: noInput, body: generationInfo.extend({ type: z.enum(NPC_TYPES).optional() }).strict() },
  stats: { params: noInput, body: statsBody },
  image: { params: noInput, body: noInput },
};

export const imageMimeExtensions = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
});
