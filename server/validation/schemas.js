import { z } from 'zod';

export const LIMITS = Object.freeze({
  id: 128,
  shortText: 120,
  text: 500,
  locationText: 250,
  listItems: 20,
  locations: 50,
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

const location = z.object({
  id: id.optional(),
  name: string(),
  relation: string(LIMITS.locationText),
  background: string(LIMITS.locationText),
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
  hp: hitPoints,
  level: score,
  alignment: string(),
  classes: list,
  titles: list,
  races: list,
  locations: z.array(location).max(LIMITS.locations),
};

const writableInfo = z.object(sharedInfo).strict();
const generationInfo = z.object({
  name: sharedInfo.name.optional(),
  gender: sharedInfo.gender.optional(),
  physical_description: sharedInfo.physical_description.optional(),
  background: sharedInfo.background.optional(),
  str: score.optional(), dex: score.optional(), con: score.optional(), int: score.optional(), wis: score.optional(), cha: score.optional(),
  hp: hitPoints.optional(), level: score.optional(), alignment: sharedInfo.alignment.optional(),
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
  npcCreate: { params: noInput, body: writableInfo.extend({ type: z.enum(NPC_TYPES) }).strict() },
  npcUpdate: { params: infoParams, body: writableInfo.extend({ type: z.enum(NPC_TYPES) }).strict() },
  playerBackground: { params: noInput, body: generationInfo },
  npcBackground: { params: noInput, body: generationInfo.extend({ type: z.enum(NPC_TYPES).optional() }).strict() },
  playerAppearance: { params: noInput, body: generationInfo },
  npcAppearance: { params: noInput, body: generationInfo.extend({ type: z.enum(NPC_TYPES).optional() }).strict() },
  stats: { params: noInput, body: statsBody },
  image: { params: noInput, body: noInput },
};

export const imageMimeExtensions = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
});
