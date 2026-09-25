import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { checkInfoAccess } from './services/infoAccess.js';
import { NPC_TYPES, prepareInfoInsert, publicInfo } from './services/infoData.js';
import { parseGeminiJson } from './services/aiResponse.js';

dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const GENERATION_UNAVAILABLE_MESSAGE = 'AI generation is temporarily unavailable. Please try again later.';

function generationErrorResponse(error, includeRateLimit = true) {
  if (error?.status === 503) {
    return { status: 503, error: GENERATION_UNAVAILABLE_MESSAGE };
  }
  if (includeRateLimit && error?.status === 429) {
    return { status: 429, error: 'Rate limit exceeded. Please try again later.' };
  }
  return { status: 500, error: 'An unexpected error occurred' };
}

const configs = {
  players: {
    table: 'players',
    locationTable: 'player_locations',
    foreignKey: 'player_id',
    singular: 'player',
    plural: 'players',
  },
  npcs: {
    table: 'npcs',
    locationTable: 'npc_locations',
    foreignKey: 'npc_id',
    singular: 'npc',
    plural: 'npcs',
  },
};

export function blankIfEmpty(value) {
  if (value === undefined || value === null) return 'blank';
  if (typeof value === 'string' && value.trim() === '') return 'blank';
  if (Array.isArray(value) && value.length === 0) return 'blank';
  return value;
}

function generationPrompt(body, kind) {
  const npcRule = kind === 'npcs'
    ? '- Type must be exactly one of: Non-Player Enemy, Non-Player Neutral, Non-Player Ally.'
    : '- This is a player. Do not include a type field.';
  const typeShape = kind === 'npcs' ? '\n        "type": "string",' : '';
  const typeInput = kind === 'npcs' ? `\n        "type": ${JSON.stringify(blankIfEmpty(body.type))},` : '';
  return `
Complete the following Dungeons & Dragons ${kind === 'npcs' ? 'NPC' : 'player'} information.
Rules:
- If a field is "blank", generate a fitting value.
- Preserve fields that already contain information.
- Return only valid JSON without markdown or explanations.
${npcRule}
- Classes: Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard.
Use this JSON shape:
{
  "name": "string",${typeShape}
  "physical_description": "string",
  "background": "string",
  "locations": [{ "name": "string", "relation": "string", "background": "string" }],
  "races": ["string"],
  "alignment": "string",
  "titles": ["string"],
  "classes": ["string"],
  "gender": "string"
}
Input:
{
  "str": ${JSON.stringify(blankIfEmpty(body.str))},
  "dex": ${JSON.stringify(blankIfEmpty(body.dex))},
  "con": ${JSON.stringify(blankIfEmpty(body.con))},
  "int": ${JSON.stringify(blankIfEmpty(body.int))},
  "wis": ${JSON.stringify(blankIfEmpty(body.wis))},
  "cha": ${JSON.stringify(blankIfEmpty(body.cha))},
  "name": ${JSON.stringify(blankIfEmpty(body.name))},${typeInput}
  "physical_description": ${JSON.stringify(blankIfEmpty(body.physical_description))},
  "background": ${JSON.stringify(blankIfEmpty(body.background))},
  "locations": ${JSON.stringify(blankIfEmpty(body.locations))},
  "races": ${JSON.stringify(blankIfEmpty(body.races))},
  "alignment": ${JSON.stringify(blankIfEmpty(body.alignment))},
  "titles": ${JSON.stringify(blankIfEmpty(body.titles))},
  "classes": ${JSON.stringify(blankIfEmpty(body.classes))},
  "gender": ${JSON.stringify(blankIfEmpty(body.gender))}
}`;
}

async function generateBackground(req, res, kind) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: [{ text: generationPrompt(req.body, kind) }],
    });
    const result = parseGeminiJson(response.text);
    if (kind === 'players') {
      delete result.type;
    } else if (!NPC_TYPES.has(result.type)) {
      return res.status(502).json({ error: 'Generation returned an unsupported NPC type' });
    }
    return res.json(result);
  } catch (error) {
    console.error('Error generating background:', error);
    const failure = generationErrorResponse(error);
    return res.status(failure.status).json({ error: failure.error });
  }
}

export const generate_player_background = (req, res) => generateBackground(req, res, 'players');
export const generate_npc_background = (req, res) => generateBackground(req, res, 'npcs');

async function generateStats(req, res) {
  const prompt = `Allocate exactly ${JSON.stringify(blankIfEmpty(req.body.ASbonuses))} Dungeons & Dragons ability-score bonus points according to the supplied classes. Return only JSON with numeric str, dex, con, int, wis, and cha fields. Stats: ${JSON.stringify(blankIfEmpty(req.body.stats))}. Classes: ${JSON.stringify(blankIfEmpty(req.body.classes))}.`;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: [{ text: prompt }],
    });
    return res.json(parseGeminiJson(response.text));
  } catch (error) {
    console.error('Error generating stats:', error);
    const failure = generationErrorResponse(error);
    return res.status(failure.status).json({ error: failure.error });
  }
}

export const generate_player_stats = generateStats;
export const generate_npc_stats = generateStats;

async function generateAppearance(req, res, kind) {
  const info = publicInfo(req.body, kind);
  const prompt = `Generate only an image representing this Dungeons & Dragons ${kind === 'npcs' ? 'NPC' : 'player'}: ${JSON.stringify(info)}`;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-lite',
      contents: [{ text: prompt }],
    });
    const parts = response.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((part) => part.inlineData);
    if (!imagePart) return res.status(502).json({ error: 'Failed to generate image' });

    const imageBuffer = Buffer.from(imagePart.inlineData.data, 'base64');
    const extension = imagePart.inlineData.mimeType.split('/')[1];
    const filePath = `${req.user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from('char_images').upload(filePath, imageBuffer, {
      contentType: imagePart.inlineData.mimeType,
      upsert: false,
    });
    if (uploadError) return res.status(500).json({ error: 'Failed to upload image' });
    const { data } = supabase.storage.from('char_images').getPublicUrl(filePath);
    return res.json({ imageUrl: data.publicUrl, imagePath: filePath });
  } catch (error) {
    console.error('Error generating appearance:', error);
    const failure = generationErrorResponse(error, false);
    return res.status(failure.status).json({ error: failure.error });
  }
}

export const generate_player_appearance = (req, res) => generateAppearance(req, res, 'players');
export const generate_npc_appearance = (req, res) => generateAppearance(req, res, 'npcs');

export async function submit_image(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const extension = req.file.originalname.split('.').pop();
    const filePath = `${req.user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from('char_images').upload(filePath, req.file.buffer, {
      contentType: req.file.mimetype,
      upsert: false,
    });
    if (error) return res.status(500).json({ error: 'Failed to upload image' });
    const { data } = supabase.storage.from('char_images').getPublicUrl(filePath);
    return res.json({ imageUrl: data.publicUrl, imagePath: filePath });
  } catch (error) {
    console.error('Error uploading image:', error);
    return res.status(500).json({ error: 'An unexpected error occurred' });
  }
}

async function fetchLocations(config, infoId) {
  return supabase.from(config.locationTable).select().eq(config.foreignKey, infoId);
}

async function syncLocations(config, infoId, locations) {
  const submittedIds = locations
    .map((location) => location.id)
    .filter((id) => id && String(id) !== '0')
    .map(String);
  let deleteQuery = supabase.from(config.locationTable).delete().eq(config.foreignKey, infoId);
  if (submittedIds.length > 0) deleteQuery = deleteQuery.not('id', 'in', `(${submittedIds.join(',')})`);
  const { error: deleteError } = await deleteQuery;
  if (deleteError) throw deleteError;

  for (const location of locations) {
    const values = { name: location.name, relation: location.relation, background: location.background };
    const query = location.id && String(location.id) !== '0'
      ? supabase.from(config.locationTable).update(values).eq('id', location.id).eq(config.foreignKey, infoId)
      : supabase.from(config.locationTable).insert([{ ...values, [config.foreignKey]: infoId }]);
    const { error } = await query;
    if (error) throw error;
  }
}

async function saveInfo(req, res, kind) {
  const config = configs[kind];
  const userId = req.user.id;
  const infoId = req.params.infoId || req.body.id;
  try {
    const { infoRow, locations } = prepareInfoInsert({ ...req.body, id: infoId }, userId, kind);
    if (infoId && infoId !== '0' && infoId !== 0) {
      if (!await checkInfoAccess(supabase, config.table, infoId, userId)) {
        return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
      }
      const { data, error } = await supabase.from(config.table).update(infoRow)
        .eq('id', infoId).eq('user_id', userId).select('id');
      if (error) throw error;
      if (!data?.length) return res.status(404).json({ error: `${config.singular} not found` });
      await syncLocations(config, infoId, locations);
      const { data: savedInfo, error: savedError } = await supabase.from(config.table).select()
        .eq('id', infoId).eq('user_id', userId).single();
      if (savedError) throw savedError;
      const { data: savedLocations, error: locationError } = await fetchLocations(config, infoId);
      if (locationError) throw locationError;
      return res.json({
        message: `${config.singular} updated successfully`,
        [`${config.singular}_id`]: infoId,
        [config.singular]: { ...publicInfo(savedInfo, kind), locations: savedLocations },
      });
    }

    const { data: inserted, error } = await supabase.from(config.table).insert(infoRow).select().single();
    if (error) throw error;
    await syncLocations(config, inserted.id, locations);
    const { data: savedLocations, error: locationError } = await fetchLocations(config, inserted.id);
    if (locationError) throw locationError;
    return res.status(201).json({
      message: `${config.singular} created successfully`,
      [`${config.singular}_id`]: inserted.id,
      [config.singular]: { ...publicInfo(inserted, kind), locations: savedLocations },
    });
  } catch (error) {
    if (error instanceof TypeError) return res.status(400).json({ error: error.message });
    console.error(`Error saving ${config.singular}:`, error);
    return res.status(500).json({ error: `Failed to save ${config.singular}` });
  }
}

async function listInfo(req, res, kind) {
  const config = configs[kind];
  try {
    const { data, error } = await supabase.from(config.table).select().eq('user_id', req.user.id);
    if (error) throw error;
    return res.json({ [config.plural]: (data || []).map((info) => publicInfo(info, kind)) });
  } catch (error) {
    console.error(`Error listing ${config.plural}:`, error);
    return res.status(500).json({ error: `Failed to fetch ${config.plural}` });
  }
}

async function getInfo(req, res, kind) {
  const config = configs[kind];
  const infoId = req.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { data, error } = await supabase.from(config.table).select()
      .eq('id', infoId).eq('user_id', req.user.id).single();
    if (error) throw error;
    const { data: locations, error: locationError } = await fetchLocations(config, infoId);
    if (locationError) throw locationError;
    return res.json({ [config.singular]: { ...publicInfo(data, kind), locations } });
  } catch (error) {
    console.error(`Error fetching ${config.singular}:`, error);
    return res.status(500).json({ error: `Failed to fetch ${config.singular}` });
  }
}

async function getLocations(req, res, kind) {
  const config = configs[kind];
  const infoId = req.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { data, error } = await fetchLocations(config, infoId);
    if (error) throw error;
    return res.json({ locations: data });
  } catch (error) {
    console.error(`Error fetching ${config.singular} locations:`, error);
    return res.status(500).json({ error: `Failed to fetch ${config.singular} locations` });
  }
}

async function deleteInfo(req, res, kind) {
  const config = configs[kind];
  const infoId = req.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { error: locationError } = await supabase.from(config.locationTable).delete().eq(config.foreignKey, infoId);
    if (locationError) throw locationError;
    const { error } = await supabase.from(config.table).delete().eq('id', infoId).eq('user_id', req.user.id);
    if (error) throw error;
    return res.json({ message: `${config.singular} deleted successfully` });
  } catch (error) {
    console.error(`Error deleting ${config.singular}:`, error);
    return res.status(500).json({ error: `Failed to delete ${config.singular}` });
  }
}

export const save_player = (req, res) => saveInfo(req, res, 'players');
export const save_npc = (req, res) => saveInfo(req, res, 'npcs');
export const list_players = (req, res) => listInfo(req, res, 'players');
export const list_npcs = (req, res) => listInfo(req, res, 'npcs');
export const get_player = (req, res) => getInfo(req, res, 'players');
export const get_npc = (req, res) => getInfo(req, res, 'npcs');
export const get_player_locations = (req, res) => getLocations(req, res, 'players');
export const get_npc_locations = (req, res) => getLocations(req, res, 'npcs');
export const delete_player = (req, res) => deleteInfo(req, res, 'players');
export const delete_npc = (req, res) => deleteInfo(req, res, 'npcs');
