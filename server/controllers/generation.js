import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { InvalidGenerationResponseError, parseGeminiJson, validateGeneratedBackground, validateGeneratedStats } from '../services/aiResponse.js';
import { generationErrorResponse } from '../services/generationError.js';

dotenv.config();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const GENERATION_UNAVAILABLE_MESSAGE = 'AI generation is temporarily unavailable. Please try again later.';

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
