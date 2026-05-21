import { GoogleGenAI } from "@google/genai";
import dotenv from 'dotenv';
import multer from 'multer';
import crypto from 'crypto';
import { createClient } from "@supabase/supabase-js";

dotenv.config();

console.log("Loaded SUPABASE_URL:", process.env.SUPABASE_URL);
console.log("Loaded SECRET KEY:", process.env.SUPABASE_SECRET_KEY ? "exists" : "missing");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

const user_id = 1;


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
        const AS = blankIfEmpty(req.body.AS);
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
        - Allow multiple classes if level is above 1 and they meet the AS requirements for the classes.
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
        "AS": ${JSON.stringify(AS)},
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
    - if multiple classes are given, and a stat is too few points to meet the requirements, determine how many points need to be allocated to meet the requirements and allocate those points first before allocating to other stats. If a stat has too few points regardless of additional bonus points, use up all the bonus points and artifically add enough points to satisfy the bare 13 for the class.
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

// save returned base64 images to supabase storage, and return the public url.
export async function generate_appearance(req, res) {
    const background = blankIfEmpty(req.body.background);
    const type = blankIfEmpty(req.body.type);
    const name = blankIfEmpty(req.body.name);
    const races = blankIfEmpty(req.body.races);
    const titles = blankIfEmpty(req.body.titles);
    const physicalDescription = blankIfEmpty(req.body.physicalDescription);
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
    Given the following Dungeons & Dragons character information, generate an image for the character.
    Rules:
    - Do not change any of the information provided.
    - Generate an image that accurately represents the character based on the provided information.
    - Do not include explanations, only return the final image.
    - Do not return any additional text or context.

    Character info:
    {
    "name": ${JSON.stringify(name)},
    "background": ${JSON.stringify(background)},
    "type": ${JSON.stringify(type)},
    "races": ${JSON.stringify(races)},
    "titles": ${JSON.stringify(titles)},
    "physicalDescription": ${JSON.stringify(physicalDescription)},
    "classes": ${JSON.stringify(classes)},
    "alignment": ${JSON.stringify(alignment)},
    "gender": ${JSON.stringify(gender)},
    "locations": ${JSON.stringify(locationsText)}
    }
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-lite',
            contents: [
                { text: prompt }
            ]
        });

        const parts = response.candidates[0].content.parts;
        console.log("Image generation response:", parts);
        if (!parts || parts.length === 0) {
            return res.status(599).json({ error: "Failed to generate image" });
        }
        let imageurl = null;
        let imagepath = null;

        const bucketName = "char_images";

        for (const part of parts) {
            if (part.inlineData){
                const imagebuffer = Buffer.from(part.inlineData.data, 'base64');
                const mimetype = part.inlineData.mimeType;

                const extension = mimetype.split('/')[1];
                const filename = `${crypto.randomUUID()}.${extension}`;
                const filePath = `${user_id}/${filename}`;

                const { data: uploadData, error: uploadError } = await supabase.storage
                    .from(bucketName)
                    .upload(filePath, imagebuffer, {
                        contentType: mimetype,
                        upsert: false,
                });
                if (uploadError) {
                    console.error("Supabase upload error:", uploadError);
                    return res.status(500).json({ error: "Failed to upload image" });
                }

                const { data: publicUrlData } = supabase.storage
                    .from(bucketName)
                    .getPublicUrl(filePath);

                imageurl = publicUrlData.publicUrl;
            }
        }
        if (imageurl) {
            return res.json({ imageUrl: imageurl });
        } else {
            return res.status(500).json({ error: "Failed to generate image" });
        }
    }
    catch (error) {
        console.error("Error in generate_image function:", error);
        return res.status(500).json({ error: "An unexpected error occurred" });
    }
}

export async function submit_image(req, res) {
    try {
        const file = req.file;

        if (!file) {
            console.log("No file uploaded in submit_image function");
            return res.status(400).json({ error: "No file uploaded" }); 
        }

        const bucketName = "char_images";
        const fileext = file.originalname.split('.').pop();
        const filename = `${crypto.randomUUID()}.${fileext}`;
        const filePath = `${user_id}/${filename}`;

        const { data: uploadData, error: uploadError } = await supabase.storage
            .from(bucketName)
            .upload(filePath, file.buffer, {
                contentType: file.mimetype,
                upsert: false,
        });
        
        if (uploadError) {
            console.error("Supabase upload error:", uploadError);
            return res.status(500).json({ error: "Failed to upload image" });
        }

        const { data: publicUrlData } = supabase.storage
            .from(bucketName)
            .getPublicUrl(filePath);

        return res.json({ imageUrl: publicUrlData.publicUrl  });
    } catch (error) {
        console.error("Error in submit_image function:", error);
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}