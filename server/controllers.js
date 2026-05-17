import { GoogleGenAI } from "@google/genai";
import dotenv from 'dotenv';
dotenv.config();

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});
    
function blankIfEmpty(value) {
  if (value === undefined || value === null) return "blank";

  if (typeof value === "string" && value.trim() === "") return "blank";

  if (Array.isArray(value) && value.length === 0) return "blank";

  return value;
}

export async function generate_background(req, res) {
    try {
        const background = blankIfEmpty(req.body.background);
        const type = blankIfEmpty(req.body.type);
        const name = blankIfEmpty(req.body.name);
        const races = blankIfEmpty(req.body.races);
        const titles = blankIfEmpty(req.body.titles);
        const classes = blankIfEmpty(req.body.classes);
        const alignment = blankIfEmpty(req.body.alignment);
        const gender = blankIfEmpty(req.body.gender);
        const locations = blankIfEmpty(req.body.locations);
        const locationsText = Array.isArray(locations)
        ? locations.map(location => {
            return `Name: ${location.name}, Relation: ${location.relation}, Background: ${location.background}`;
            }).join("; ")
        : locations;

        const prompt = `
        Complete the following Dungeons & Dragons character information.

        Rules:
        - If a field is "blank", generate a fitting value, can be more than 1 for arrays.
        - Do no follow generic tropes, be creative and unique.
        - If a field already has information, preserve it.
        - Return ONLY valid JSON.
        - Do not modify Type it is given so you can establish the character's role in the story.
        - Do not include markdown.
        - If input options are given, follow their spelling exactly
        - Do not include explanations.
        - Allow multiple classes if level is above 1
        - Classes: Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard
        - Genders: male, female, non-binary
        - Alignments: lawful_good, neutral_good, chaotic_good, lawful_neutral, true_neutral, chaotic_neutral, lawful_evil, neutral_evil, chaotic_evil
        Use this exact JSON shape:
        
        {
        "name": "string",
        "background": "string",
        "locations": [
            {
            "name": "string",
            "relation": "string",
            "background": "string"
            }
        ],
        "races": ["string"],
        "alignment": "string",
        "titles": ["string"],
        "classes": ["string"],
        "gender": "string"
        }

        Character info:
        {
        "name": ${JSON.stringify(name)},
        "type": ${JSON.stringify(type)},
        "background": ${JSON.stringify(background)},
        "locations": ${JSON.stringify(locations)},
        "races": ${JSON.stringify(races)},
        "alignment": ${JSON.stringify(alignment)},
        "titles": ${JSON.stringify(titles)},
        "gender": ${JSON.stringify(gender)}
        }
        `;

        console.log("Prompt for background generation:", prompt);
        const response = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: [
                { text: prompt }
            ]
        });

        const cleanedText = response.text.trim()
        .replace(/^```json/i, "")
        .replace(/^```/, "")
        .replace(/```$/, "")
        .trim();

        const parsedData = JSON.parse(cleanedText);
        console.log ("Parsed background generation response:", parsedData);
        res.json(parsedData);

    } catch (error) {
        console.error("Error in generate function:", error);
        if (error.status === 429) {
            res.status(429).json({ error: "Rate limit exceeded. Please try again later." });
        } else {
            res.status(500).json({ error: "An unexpected error occurred" });
        }
    }
}

export async function generate_stats(req, res) {
    const stats = blankIfEmpty(req.body.stats);
    const classes = blankIfEmpty(req.body.classes);
    const ASbonuses = blankIfEmpty(req.body.ASbonuses);

    const prompt = `
    Given the following Dungeons & Dragons character stats and available bonus points, allocate the points accordingly to the character's class/classes.
    Rules:
    - Do not change the number of points beyond allocating the ASbonuses.
    - If multiple classes are given, allocate based on typical class needs (e.g. a fighter would prioritize strength, a wizard would prioritize intelligence, etc.) but be creative and unique in your allocations.
    - Do not include explanations, only return the final stats in JSON format.
    Use this exact JSON shape:

    {
        "AS": {
            "strength": number,
            "dexterity": number,
            "constitution": number,
            "intelligence": number,
            "wisdom": number,
            "charisma": number
        }
    }

    Character info:
    {
    "stats": ${JSON.stringify(stats)},
    "ASbonuses": ${JSON.stringify(ASbonuses)},
    "classes": ${JSON.stringify(classes)}
    }
    `;
    try {
        // Similar structure to generate_background, but with a different prompt and expected response shape
        const response = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: [
                { text: prompt }
            ]
        });

        const cleanedText = response.text.trim()
        .replace(/^```json/i, "")
        .replace(/^```/, "")
        .replace(/```$/, "")
        .trim();

        const parsedData = JSON.parse(cleanedText);
        console.log("Parsed stats generation response:", parsedData);
        res.json(parsedData);
    } catch (error) {
        console.error("Error in generate_stats function:", error);
        if (error.status === 429) {
            res.status(429).json({ error: "Rate limit exceeded. Please try again later." });
        }
        else {
            res.status(500).json({ error: "An unexpected error occurred" });
        }
    }
}
