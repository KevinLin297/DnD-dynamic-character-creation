import { z } from 'zod';
import { ITEM_TYPES, LIMITS, NPC_TYPES } from '../validation/schemas.js';

export function parseGeminiJson(responseText) {
    if (typeof responseText !== 'string' || responseText.trim() === '') {
        throw new Error('Gemini returned an empty response.');
    }

    const cleanedText = responseText.trim()
        .replace(/^```json/i, '')
        .replace(/^```/, '')
        .replace(/```$/, '')
        .trim();

    const parsed = JSON.parse(cleanedText);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Gemini response must be a JSON object.');
    }

    return parsed;
}

const generatedText = (maximum = LIMITS.shortText) => z.string().trim().min(1).max(maximum);
const canonicalChoice = (choices) => z.preprocess(
    (value) => typeof value === 'string' ? value.trim().toLowerCase() : value,
    z.enum(choices),
);
const generatedGender = canonicalChoice(['male', 'female', 'non-binary']);
const generatedAlignment = canonicalChoice([
    'lawful good', 'neutral good', 'chaotic good',
    'lawful neutral', 'true neutral', 'chaotic neutral',
    'lawful evil', 'neutral evil', 'chaotic evil',
]);
const generatedLocation = z.object({
    name: generatedText(),
    relation: generatedText(LIMITS.locationText),
    background: generatedText(LIMITS.locationText),
});
const generatedModifier = z.number().int().min(-20).max(20);
const generatedItem = z.object({
    name: generatedText(),
    item_type: z.enum(ITEM_TYPES),
    description: generatedText(LIMITS.text),
    quantity: z.number().int().min(1).max(99),
    str_modifier: generatedModifier,
    dex_modifier: generatedModifier,
    con_modifier: generatedModifier,
    int_modifier: generatedModifier,
    wis_modifier: generatedModifier,
    cha_modifier: generatedModifier,
    effectiveness: z.number().int().min(0).max(100),
});
const generatedStatus = z.object({
    name: generatedText(LIMITS.statusText),
    str_modifier: generatedModifier,
    dex_modifier: generatedModifier,
    con_modifier: generatedModifier,
    int_modifier: generatedModifier,
    wis_modifier: generatedModifier,
    cha_modifier: generatedModifier,
});
const generatedSkill = generatedStatus.extend({ description: generatedText(LIMITS.text) });
const generatedBackgroundFields = {
    name: generatedText(),
    physical_description: generatedText(LIMITS.text),
    background: generatedText(LIMITS.text),
    locations: z.array(generatedLocation).min(1).max(LIMITS.locations),
    inventory: z.array(generatedItem).min(1).max(LIMITS.items),
    statuses: z.array(generatedStatus).max(3),
    skills: z.array(generatedSkill).max(3),
    races: z.array(generatedText()).min(1).max(LIMITS.listItems),
    alignment: generatedAlignment,
    titles: z.array(generatedText()).min(1).max(LIMITS.listItems),
    classes: z.array(generatedText()).min(1).max(LIMITS.listItems),
    gender: generatedGender,
};
const playerBackground = z.object(generatedBackgroundFields).strict();
const npcBackground = z.object({ ...generatedBackgroundFields, type: z.enum(NPC_TYPES) }).strict();
const generatedStats = z.object({
    str: z.number().int().min(0).max(20),
    dex: z.number().int().min(0).max(20),
    con: z.number().int().min(0).max(20),
    int: z.number().int().min(0).max(20),
    wis: z.number().int().min(0).max(20),
    cha: z.number().int().min(0).max(20),
}).strict();
const backgroundFields = Object.keys(generatedBackgroundFields);
const abilityFields = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export class InvalidGenerationResponseError extends Error {
    constructor(message = 'The generation provider returned an invalid response.') {
        super(message);
        this.name = 'InvalidGenerationResponseError';
    }
}

function hasProvidedValue(value) {
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== null;
}

export function validateGeneratedBackground(value, kind, supplied = {}) {
    const schema = kind === 'npcs' ? npcBackground : playerBackground;
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new InvalidGenerationResponseError();
    const result = { ...parsed.data };
    for (const field of backgroundFields) {
        if (hasProvidedValue(supplied[field])) result[field] = supplied[field];
    }
    if (kind === 'npcs' && hasProvidedValue(supplied.type)) result.type = supplied.type;
    return result;
}

export function validateGeneratedStats(value, requested) {
    const parsed = generatedStats.safeParse(value);
    if (!parsed.success) throw new InvalidGenerationResponseError();
    let allocated = 0;
    for (const ability of abilityFields) {
        if (parsed.data[ability] < requested.stats[ability]) throw new InvalidGenerationResponseError();
        allocated += parsed.data[ability] - requested.stats[ability];
    }
    if (allocated !== requested.ASbonuses) throw new InvalidGenerationResponseError();
    return parsed.data;
}
