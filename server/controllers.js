import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { checkInfoAccess } from './services/infoAccess.js';
import { NPC_TYPES, prepareInfoInsert, publicInfo } from './services/infoData.js';
import { InvalidGenerationResponseError, parseGeminiJson, validateGeneratedBackground, validateGeneratedStats } from './services/aiResponse.js';
import { generationErrorResponse } from './services/generationError.js';
import { sessionServiceInstance as sessionService } from './services/sessions.js';
import { applyPlayAction, itemFitsSlot, PlayActionError, publicPlayState } from './services/playActions.js';

dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const GENERATION_UNAVAILABLE_MESSAGE = 'AI generation is temporarily unavailable. Please try again later.';

export async function get_profile(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const { data, error } = await supabase.from('profiles')
      .select('username').eq('id', req.user.id).maybeSingle();
    if (error) return res.status(500).json({ error: 'Unable to load profile' });
    return res.json({ username: data?.username ?? null });
  } catch {
    return res.status(500).json({ error: 'Unable to load profile' });
  }
}

const configs = {
  players: {
    table: 'players',
    locationTable: 'player_locations',
    foreignKey: 'player_id',
    singular: 'player',
    plural: 'players',
    itemOwnerKey: 'player_id',
    skillOwnerKey: 'player_id',
  },
  npcs: {
    table: 'npcs',
    locationTable: 'npc_locations',
    foreignKey: 'npc_id',
    singular: 'npc',
    plural: 'npcs',
    itemOwnerKey: 'npc_id',
    skillOwnerKey: 'npc_id',
  },
};

export function blankIfEmpty(value) {
  if (value === undefined || value === null) return 'blank';
  if (typeof value === 'string' && value.trim() === '') return 'blank';
  if (Array.isArray(value) && value.length === 0) return 'blank';
  return value;
}

function generationEntries(entries) {
  if (!Array.isArray(entries)) return entries;
  return entries.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    const value = { ...entry };
    delete value.id;
    return value;
  });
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
- Gender must be one of: male, female, non-binary.
- Alignment must be one of: lawful good, neutral good, chaotic good, lawful neutral, true neutral, chaotic neutral, lawful evil, neutral evil, chaotic evil.
- Item types: Weapon, Chestplate, Gauntlets, Leggings, Shield, Headwear, Footwear, Accessory, Tool, Consumable, Quest Item, Miscellaneous.
- Generate zero to three statuses and zero to three passives when they fit the character. Empty arrays are valid when none fit.
Use this JSON shape:
{
  "name": "string",${typeShape}
  "physical_description": "string",
  "background": "string",
  "locations": [{ "name": "string", "relation": "string", "background": "string" }],
  "inventory": [{ "name": "string", "item_type": "Weapon", "description": "string", "quantity": 1, "str_modifier": 0, "dex_modifier": 0, "con_modifier": 0, "int_modifier": 0, "wis_modifier": 0, "cha_modifier": 0, "effectiveness": 0 }],
  "statuses": [{ "name": "string", "str_modifier": 0, "dex_modifier": 0, "con_modifier": 0, "int_modifier": 0, "wis_modifier": 0, "cha_modifier": 0 }],
  "skills": [{ "name": "string", "description": "string", "str_modifier": 0, "dex_modifier": 0, "con_modifier": 0, "int_modifier": 0, "wis_modifier": 0, "cha_modifier": 0 }],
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
  "locations": ${JSON.stringify(blankIfEmpty(generationEntries(body.locations)))},
  "inventory": ${JSON.stringify(blankIfEmpty(generationEntries(body.inventory)))},
  "statuses": ${JSON.stringify(blankIfEmpty(body.statuses))},
  "skills": ${JSON.stringify(blankIfEmpty(generationEntries(body.skills)))},
  "races": ${JSON.stringify(blankIfEmpty(body.races))},
  "alignment": ${JSON.stringify(blankIfEmpty(body.alignment))},
  "titles": ${JSON.stringify(blankIfEmpty(body.titles))},
  "classes": ${JSON.stringify(blankIfEmpty(body.classes))},
  "gender": ${JSON.stringify(blankIfEmpty(body.gender))}
}`;
}

async function generateBackgroundContent(contents) {
  const retryDelays = [400, 1000];
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents,
      });
    } catch (error) {
      if (error?.status !== 503 || attempt >= retryDelays.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
    }
  }
}

async function generateBackground(req, res, kind) {
  const body = req.validated?.body ?? req.body;
  try {
    const response = await generateBackgroundContent([{ text: generationPrompt(body, kind) }]);
    const result = validateGeneratedBackground(parseGeminiJson(response.text), kind, body);
    return res.json(result);
  } catch (error) {
    console.error('Error generating background:', error);
    if (error instanceof InvalidGenerationResponseError) return res.status(502).json({ error: error.message });
    const response = generationErrorResponse(error, true);
    return res.status(response.status).json({ error: response.error });
  }
}

export const generate_player_background = (req, res) => generateBackground(req, res, 'players');
export const generate_npc_background = (req, res) => generateBackground(req, res, 'npcs');

async function generateStats(req, res) {
  const { ASbonuses, stats, classes } = req.validated?.body ?? req.body;
  const prompt = `Allocate exactly ${JSON.stringify(blankIfEmpty(ASbonuses))} Dungeons & Dragons ability-score bonus points according to the supplied classes. Return only JSON with numeric str, dex, con, int, wis, and cha fields. Stats: ${JSON.stringify(blankIfEmpty(stats))}. Classes: ${JSON.stringify(blankIfEmpty(classes))}.`;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: [{ text: prompt }],
    });
    return res.json(validateGeneratedStats(parseGeminiJson(response.text), { ASbonuses, stats }));
  } catch (error) {
    console.error('Error generating stats:', error);
    if (error instanceof InvalidGenerationResponseError) return res.status(502).json({ error: error.message });
    const response = generationErrorResponse(error, true);
    return res.status(response.status).json({ error: response.error });
  }
}

export const generate_player_stats = generateStats;
export const generate_npc_stats = generateStats;

export async function get_profile_picture(req, res) {
  res.set('Cache-Control', 'no-store');
  const bucket = supabase.storage.from('char_images');
  const folder = `${req.user.id}/profile`;
  const { data, error } = await bucket.list(folder, { search: 'portrait' });
  if (error) return res.status(500).json({ error: 'Unable to load profile picture' });
  const portrait = data.find(file => file.name === 'portrait');
  if (!portrait) return res.json({ imageUrl: null });
  const { data: url } = bucket.getPublicUrl(`${folder}/portrait`);
  return res.json({ imageUrl: `${url.publicUrl}?v=${encodeURIComponent(portrait.updated_at)}` });
}

export async function put_profile_picture(req, res) {
  const { buffer, mimeType } = req.validated.file;
  const bucket = supabase.storage.from('char_images');
  const path = `${req.user.id}/profile/portrait`;
  const { error } = await bucket.upload(path, buffer, { contentType: mimeType, upsert: true, cacheControl: '0' });
  if (error) return res.status(500).json({ error: 'Unable to save profile picture' });
  const { data } = bucket.getPublicUrl(path);
  return res.json({ imageUrl: `${data.publicUrl}?v=${Date.now()}` });
}

export async function submit_image(req, res) {
  try {
    const file = req.validated.file;
    const filePath = `${req.user.id}/${crypto.randomUUID()}.${file.extension}`;
    const { error } = await supabase.storage.from('char_images').upload(filePath, file.buffer, {
      contentType: file.mimeType,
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

function publicItem(item) {
  const result = { ...item };
  delete result.player_id;
  delete result.npc_id;
  return result;
}

function publicLocation(location) {
  const result = { ...location };
  delete result.player_id;
  delete result.npc_id;
  return result;
}

async function fetchItems(config, infoId) {
  const { data, error } = await supabase.from('items').select().eq(config.itemOwnerKey, infoId);
  return { data: (data || []).map(publicItem), error };
}

function publicSkill(skill) {
  const result = { ...skill };
  delete result.player_id;
  delete result.npc_id;
  return result;
}

async function fetchSkills(config, infoId) {
  const { data, error } = await supabase.from('skills').select().eq(config.skillOwnerKey, infoId);
  return { data: (data || []).map(publicSkill), error };
}

export function isMissingSkillsSchemaError(error) {
  if (!error || typeof error !== 'object') return false;
  const code = typeof error.code === 'string' ? error.code.toUpperCase() : '';
  const message = typeof error.message === 'string' ? error.message : '';
  if (code === '42P01') {
    return /relation\s+["']?(?:public\.)?skills["']?\s+does not exist/i.test(message);
  }
  if (code === 'PGRST205') {
    return /could not find the table\s+["']?(?:public\.)?skills["']?\s+in the schema cache/i.test(message);
  }
  return false;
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

async function syncItems(config, infoId, inventory) {
  const submittedIds = inventory.map((item) => item.id).filter((id) => id && String(id) !== '0').map(String);
  let deleteQuery = supabase.from('items').delete().eq(config.itemOwnerKey, infoId);
  if (submittedIds.length > 0) deleteQuery = deleteQuery.not('id', 'in', `(${submittedIds.join(',')})`);
  const { error: deleteError } = await deleteQuery;
  if (deleteError) throw deleteError;

  for (const item of inventory) {
    const { id: _id, ...values } = item;
    const query = item.id && String(item.id) !== '0'
      ? supabase.from('items').update(values).eq('id', item.id).eq(config.itemOwnerKey, infoId)
      : supabase.from('items').insert([{ ...values, [config.itemOwnerKey]: infoId }]);
    const { error } = await query;
    if (error) throw error;
  }
}

async function assertOwnedChildren(table, ownerKey, infoId, entries, label) {
  const submittedIds = entries.map((entry) => entry.id).filter((id) => id && String(id) !== '0').map(String);
  if (submittedIds.length > 0) {
    const { data: owned, error: ownedError } = await supabase.from(table).select('id')
      .eq(ownerKey, infoId).in('id', submittedIds);
    if (ownedError) throw ownedError;
    const ownedIds = new Set((owned || []).map((entry) => String(entry.id)));
    if (submittedIds.some((id) => !ownedIds.has(id))) throw new TypeError(`One or more submitted ${label} do not belong to this character.`);
  }
  return submittedIds;
}

function hasPersistedIds(entries) {
  return entries.some((entry) => entry.id && String(entry.id) !== '0');
}

function clearMissingEquipment(infoRow, inventory) {
  const itemIds = new Set(inventory.map((item) => item.id).filter(Boolean).map(String));
  infoRow.equipped_items = Object.fromEntries(Object.entries(infoRow.equipped_items || {}).map(([slot, itemId]) => [slot, itemId !== null && itemIds.has(String(itemId)) ? String(itemId) : null]));
}

function validateEquipmentAssignments(equippedItems, inventory) {
  const assignments = Object.entries(equippedItems || {}).filter(([, itemId]) => itemId !== null);
  const itemIds = assignments.map(([, itemId]) => String(itemId));
  if (new Set(itemIds).size !== itemIds.length) throw new TypeError('An inventory item can be equipped in only one slot.');
  if (itemIds.length === 0) return;
  const byId = new Map(inventory.filter((item) => item.id).map((item) => [String(item.id), item]));
  for (const [slot, itemId] of assignments) {
    const item = byId.get(String(itemId));
    if (!item || !itemFitsSlot(item.item_type, slot)) throw new TypeError('One or more equipped items do not fit their assigned slots.');
  }
}

async function syncSkills(config, infoId, skills) {
  const submittedIds = skills.map((skill) => skill.id).filter((id) => id && String(id) !== '0').map(String);
  let deleteQuery = supabase.from('skills').delete().eq(config.skillOwnerKey, infoId);
  if (submittedIds.length > 0) deleteQuery = deleteQuery.not('id', 'in', `(${submittedIds.join(',')})`);
  const { error: deleteError } = await deleteQuery;
  if (deleteError) {
    if (isMissingSkillsSchemaError(deleteError) && skills.length === 0) {
      console.warn(`Skills unavailable while saving ${config.singular}. Apply migration 202609270001_character_skills.sql and refresh the Supabase schema cache.`);
      return false;
    }
    throw deleteError;
  }

  for (const skill of skills) {
    const { id: _id, ...values } = skill;
    const query = skill.id && String(skill.id) !== '0'
      ? supabase.from('skills').update(values).eq('id', skill.id).eq(config.skillOwnerKey, infoId)
      : supabase.from('skills').insert([{ ...values, [config.skillOwnerKey]: infoId }]);
    const { error } = await query;
    if (error) throw error;
  }
  return true;
}

async function saveInfo(req, res, kind) {
  const config = configs[kind];
  const userId = req.user.id;
  const { body, params } = req.validated;
  const infoId = params.infoId;
  let createdInfoId = null;
  try {
    const { infoRow, locations, inventory, skills } = prepareInfoInsert({ ...body, id: infoId }, userId, kind);
    clearMissingEquipment(infoRow, inventory);
    if (infoId && infoId !== '0' && infoId !== 0) {
      if (!await checkInfoAccess(supabase, config.table, infoId, userId)) {
        return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
      }
      await assertOwnedChildren(config.locationTable, config.foreignKey, infoId, locations, 'locations');
      await assertOwnedChildren('items', config.itemOwnerKey, infoId, inventory, 'items');
      await assertOwnedChildren('skills', config.skillOwnerKey, infoId, skills, 'skills');
      validateEquipmentAssignments(infoRow.equipped_items, inventory);
      const { data, error } = await supabase.from(config.table).update(infoRow)
        .eq('id', infoId).eq('user_id', userId).select('id');
      if (error) throw error;
      if (!data?.length) return res.status(404).json({ error: `${config.singular} not found` });
      await syncLocations(config, infoId, locations);
      await syncItems(config, infoId, inventory);
      const skillsAvailable = await syncSkills(config, infoId, skills);
      const { data: savedInfo, error: savedError } = await supabase.from(config.table).select()
        .eq('id', infoId).eq('user_id', userId).single();
      if (savedError) throw savedError;
      const { data: savedLocations, error: locationError } = await fetchLocations(config, infoId);
      if (locationError) throw locationError;
      const { data: savedItems, error: itemError } = await fetchItems(config, infoId);
      if (itemError) throw itemError;
      let savedSkills = [];
      if (skillsAvailable) {
        const { data, error: skillError } = await fetchSkills(config, infoId);
        if (skillError) throw skillError;
        savedSkills = data;
      }
      return res.json({
        message: `${config.singular} updated successfully`,
        [`${config.singular}_id`]: infoId,
        [config.singular]: { ...publicInfo(savedInfo, kind), locations: savedLocations, inventory: savedItems, skills: savedSkills },
      });
    }

    if (hasPersistedIds(locations) || hasPersistedIds(inventory) || hasPersistedIds(skills)) {
      return res.status(400).json({ error: 'New characters cannot reference existing locations, items, or skills.' });
    }
    const { data: inserted, error } = await supabase.from(config.table).insert(infoRow).select().single();
    if (error) throw error;
    createdInfoId = inserted.id;
    await syncLocations(config, inserted.id, locations);
    await syncItems(config, inserted.id, inventory);
    const skillsAvailable = await syncSkills(config, inserted.id, skills);
    const { data: savedLocations, error: locationError } = await fetchLocations(config, inserted.id);
    if (locationError) throw locationError;
    const { data: savedItems, error: itemError } = await fetchItems(config, inserted.id);
    if (itemError) throw itemError;
    let savedSkills = [];
    if (skillsAvailable) {
      const { data, error: skillError } = await fetchSkills(config, inserted.id);
      if (skillError) throw skillError;
      savedSkills = data;
    }
    return res.status(201).json({
      message: `${config.singular} created successfully`,
      [`${config.singular}_id`]: inserted.id,
      [config.singular]: { ...publicInfo(inserted, kind), locations: savedLocations, inventory: savedItems, skills: savedSkills },
    });
  } catch (error) {
    if (createdInfoId) {
      try {
        const { error: cleanupError } = await supabase.from(config.table).delete().eq('id', createdInfoId).eq('user_id', userId);
        if (cleanupError) console.error(`Failed to roll back incomplete ${config.singular} creation:`, cleanupError);
      } catch (cleanupError) {
        console.error(`Failed to roll back incomplete ${config.singular} creation:`, cleanupError);
      }
    }
    if (error instanceof TypeError) return res.status(400).json({ error: error.message });
    if (error.code === 'PT409') return res.status(409).json({ error: error.message });
    if (isMissingSkillsSchemaError(error)) return res.status(503).json({ error: 'Skills storage is not ready. Apply the pending database migration and try again.' });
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
  const infoId = req.validated.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { data, error } = await supabase.from(config.table).select()
      .eq('id', infoId).eq('user_id', req.user.id).single();
    if (error) throw error;
    const { data: locations, error: locationError } = await fetchLocations(config, infoId);
    if (locationError) throw locationError;
    const { data: inventory, error: itemError } = await fetchItems(config, infoId);
    if (itemError) throw itemError;
    let { data: skills, error: skillError } = await fetchSkills(config, infoId);
    if (skillError) {
      if (!isMissingSkillsSchemaError(skillError)) throw skillError;
      console.warn(`Skills unavailable while fetching ${config.singular} ${infoId}. Apply migration 202609270001_character_skills.sql and refresh the Supabase schema cache.`);
      skills = [];
    }
    return res.json({ [config.singular]: { ...publicInfo(data, kind), locations, inventory, skills } });
  } catch (error) {
    console.error(`Error fetching ${config.singular}:`, error);
    return res.status(500).json({ error: `Failed to fetch ${config.singular}` });
  }
}

async function getLocations(req, res, kind) {
  const config = configs[kind];
  const infoId = req.validated.params.infoId;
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
  const infoId = req.validated.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { error: locationError } = await supabase.from(config.locationTable).delete().eq(config.foreignKey, infoId);
    if (locationError) throw locationError;
    const { error: itemError } = await supabase.from('items').delete().eq(config.itemOwnerKey, infoId);
    if (itemError) throw itemError;
    const { error: skillError } = await supabase.from('skills').delete().eq(config.skillOwnerKey, infoId);
    if (skillError) throw skillError;
    const { error } = await supabase.from(config.table).delete().eq('id', infoId).eq('user_id', req.user.id);
    if (error) throw error;
    return res.json({ message: `${config.singular} deleted successfully` });
  } catch (error) {
    console.error(`Error deleting ${config.singular}:`, error);
    return res.status(500).json({ error: `Failed to delete ${config.singular}` });
  }
}

export async function get_copy_item(req, res) {
  const itemId = req.validated.params.itemId;
  try {
    const { data: item, error } = await supabase.from('items').select().eq('id', itemId).maybeSingle();
    if (error) throw error;
    if (!item) return res.status(404).json({ error: 'Item not found' });
    const kind = item.player_id ? 'players' : 'npcs';
    const config = configs[kind];
    const ownerId = item[config.itemOwnerKey];
    if (!ownerId || !await checkInfoAccess(supabase, config.table, ownerId, req.user.id)) {
      return res.status(404).json({ error: 'Item not found' });
    }
    return res.json({ item: publicItem(item) });
  } catch (error) {
    console.error('Error fetching item copy source:', error);
    return res.status(500).json({ error: 'Failed to fetch item' });
  }
}

export async function get_copy_location(req, res) {
  const { ownerKind, locationId } = req.validated.params;
  const config = configs[ownerKind];
  try {
    const { data: location, error } = await supabase.from(config.locationTable).select().eq('id', locationId).maybeSingle();
    if (error) throw error;
    if (!location) return res.status(404).json({ error: 'Location not found' });
    const ownerId = location[config.foreignKey];
    if (!ownerId || !await checkInfoAccess(supabase, config.table, ownerId, req.user.id)) {
      return res.status(404).json({ error: 'Location not found' });
    }
    return res.json({ location: publicLocation(location) });
  } catch (error) {
    console.error('Error fetching location copy source:', error);
    return res.status(500).json({ error: 'Failed to fetch location' });
  }
}

async function fetchOwnedPlayRow(config, infoId, userId) {
  return supabase.from(config.table).select('id,current_hp,max_hp,statuses,spell_slots,equipped_items')
    .eq('id', infoId).eq('user_id', userId).maybeSingle();
}

async function updatePlayRow(config, infoId, userId, values) {
  return supabase.from(config.table).update(values).eq('id', infoId).eq('user_id', userId)
    .select('id,current_hp,max_hp,statuses,spell_slots,equipped_items').single();
}

async function playAction(req, res, kind) {
  const config = configs[kind];
  const actorId = req.validated.params.infoId;
  const action = req.validated.body;
  const userId = req.user.id;
  try {
    const { data: actor, error: actorError } = await fetchOwnedPlayRow(config, actorId, userId);
    if (actorError) throw actorError;
    if (!actor) return res.status(404).json({ error: `${config.singular} not found` });

    if (action.type === 'deal_damage') {
      if (action.targetKind === kind && String(action.targetId) === String(actorId)) {
        return res.status(400).json({ error: 'Choose another character as the damage target.' });
      }
      const targetConfig = configs[action.targetKind];
      const { data: target, error: targetError } = await fetchOwnedPlayRow(targetConfig, action.targetId, userId);
      if (targetError) throw targetError;
      if (!target) return res.status(404).json({ error: 'Damage target not found' });
      const { data: updatedTarget, error: updateError } = await supabase.rpc('damage_owned_target', {
        p_user: userId, p_actor: actorId, p_kind: kind, p_target: action.targetId,
        p_target_kind: action.targetKind, p_amount: action.amount,
      });
      if (updateError) throw updateError;
      return res.json({
        actor: { kind, ...publicPlayState(actor) },
        target: { kind: action.targetKind, ...publicPlayState(updatedTarget) },
      });
    }

    if (action.type === 'equip_item') {
      const { data: item, error: itemError } = await supabase.from('items').select('id,item_type')
        .eq('id', action.itemId).eq(config.itemOwnerKey, actorId).maybeSingle();
      if (itemError) throw itemError;
      if (!item) return res.status(404).json({ error: 'Inventory item not found' });
      if (!itemFitsSlot(item.item_type, action.slot)) return res.status(400).json({ error: `${item.item_type} items cannot be equipped in that slot.` });
    }

    const { data: updatedActor, error: updateError } = await updatePlayRow(
      config,
      actorId,
      userId,
      applyPlayAction(actor, action),
    );
    if (updateError) throw updateError;
    return res.json({ actor: { kind, ...publicPlayState(updatedActor) } });
  } catch (error) {
    if (error instanceof PlayActionError) return res.status(error.status).json({ error: error.message });
    if (['PT409','PT404'].includes(error.code)) return res.status(Number(error.code.slice(2))).json({ error: error.message });
    console.error(`Error applying ${config.singular} play action:`, error);
    return res.status(500).json({ error: `Failed to update ${config.singular}` });
  }
}

export async function create_session(req, res) {
  const { sessionId, joinCode } = await sessionService.createSession(req.user.id);
  return res.status(201).json({ sessionId, joinCode });
}

export async function update_encounter(req, res) {
  const { sessionId } = req.validated.params;
  await sessionService.encounter(sessionId, req.user.id, req.validated.body);
  return res.status(204).end();
}

export async function resume_session(req, res) {
  const result = await sessionService.resumeSession(req.validated.params.sessionId, req.user.id);
  return res.json(result);
}

export async function join_session(req, res) {
  const { sessionId } = await sessionService.joinSession(req.user.id, req.validated.body.joinCode, req.validated.body.characterId);
  return res.status(200).json({ sessionId });
}

export async function leave_session(req, res) {
  const { sessionId } = req.validated.params;
  await sessionService.leaveSession(sessionId, req.user.id);
  return res.status(204).end();
}

export async function delete_session(req, res) {
  const { sessionId } = req.validated.params;
  await sessionService.endSession(sessionId, req.user.id);
  return res.status(204).end();
}

export async function get_session_snapshot(req, res) {
  const { sessionId } = req.validated.params;
  const snapshot = await sessionService.getSnapshot(sessionId, req.user.id);
  return res.status(200).json(snapshot);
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
export const play_player_action = (req, res) => playAction(req, res, 'players');
export const play_npc_action = (req, res) => playAction(req, res, 'npcs');
