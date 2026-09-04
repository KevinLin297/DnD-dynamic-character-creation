import { GoogleGenAI } from "@google/genai";
import dotenv from 'dotenv';
import multer from 'multer';
import crypto from 'crypto';
import { createClient } from "@supabase/supabase-js";
import { checkCharacterAccess } from './services/characterAccess.js';
import { prepareCharacterInsert } from './services/characterData.js';
import { parseGeminiJson } from './services/aiResponse.js';

dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});
    
export function blankIfEmpty(value) {
  if (value === undefined || value === null) return "blank";

  if (typeof value === "string" && value.trim() === "") return "blank";

  if (Array.isArray(value) && value.length === 0) return "blank";

  return value;
}

export async function generate_background(req, res) {
    try {
        const user_id = req.user.id;
        const background = blankIfEmpty(req.body.background);
        const abilityScores = {
            str: blankIfEmpty(req.body.str),
            dex: blankIfEmpty(req.body.dex),
            con: blankIfEmpty(req.body.con),
            int: blankIfEmpty(req.body.int),
            wis: blankIfEmpty(req.body.wis),
            cha: blankIfEmpty(req.body.cha),
        };
        const type = blankIfEmpty(req.body.type);
        const name = blankIfEmpty(req.body.name);
        const races = blankIfEmpty(req.body.races);
        const titles = blankIfEmpty(req.body.titles);
        const classes = blankIfEmpty(req.body.classes);
        const alignment = blankIfEmpty(req.body.alignment);
        const gender = blankIfEmpty(req.body.gender);
        const locations = blankIfEmpty(req.body.locations);
        const physicalDescription = blankIfEmpty(req.body.physicalDescription);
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
        - Type can be Player, Non-Player Enemy, Non-Player Ally, Non-Player Neutral.
        - Do not include markdown.
        - If input options are given, follow their spelling exactly
        - Do not include explanations.
        - Allow multiple classes if level is above 1 and they meet the AS requirements for the classes.
        - Classes: Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard
        - Genders: male, female, non-binary
<<<<<<< HEAD
        - Alignments: lawful Good, neutral Good, chaotic Good, lawful Neutral, true Neutral, chaotic Neutral, lawful Evil, neutral Evil, chaotic Evil
=======
        - Alignments: lawful good, neutral good, chaotic good, lawful neutral, true neutral, chaotic neutral, lawful evil, neutral evil, chaotic evil
>>>>>>> 82a74b9764eb2aae48825a672bb7ed9d2bc2b184
        Use this exact JSON shape:
        
        {
        "name": "string",
        "type": "string",
        "physicalDescription": "string",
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
        "str": ${JSON.stringify(abilityScores.str)},
        "dex": ${JSON.stringify(abilityScores.dex)},
        "con": ${JSON.stringify(abilityScores.con)},
        "int": ${JSON.stringify(abilityScores.int)},
        "wis": ${JSON.stringify(abilityScores.wis)},
        "cha": ${JSON.stringify(abilityScores.cha)},
        "name": ${JSON.stringify(name)},
        "type": ${JSON.stringify(type)},
        "physicalDescription": ${JSON.stringify(physicalDescription)},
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

        const parsedData = parseGeminiJson(response.text);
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

//misleading actually just allocates AS bonuses based on class and existing stats, does not generate new stats from scratch. See prompt for details.
export async function generate_stats(req, res) {
    const user_id = req.user.id;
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
        "str": number,
        "dex": number,
        "con": number,
        "int": number,
        "wis": number,
        "cha": number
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

        const parsedData = parseGeminiJson(response.text);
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
    const user_id = req.user.id;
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

// needs to remove old image
export async function submit_image(req, res) {
    const user_id = req.user.id;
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

        return res.json({ imageUrl: publicUrlData.publicUrl, imagePath: filePath });
    } catch (error) {
        console.error("Error in submit_image function:", error);
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}


export async function upload_character(req, res) {
    const user_id = req.user.id;

    try {
        if (req.body.id !== 0 && req.body.id !== '0') {
            const character = await checkCharacterAccess(supabase, req.body.id, user_id);
            const characterData = { ...req.body };
            const characterId = characterData.id;
            const locations = characterData.locations || [];
            delete characterData.id;
            delete characterData.locations;

            if (!character && req.body.id != 0) {
                console.error("User does not have access to this character");
                return res.status(403).json({ error: "User does not have access to this character" });
            }

            const { data, error } = await supabase
                .from('characters')
                .update(characterData)
                .eq('id', characterId)
                .eq('user_id', user_id)
                .select('id');

            if (error) {
                console.error("Supabase update error:", error);
                return res.status(500).json({ error: "Failed to update character" });
            }

            if (data.length === 0) {
                console.error("No character found to update with the given id and user_id");
                return res.status(404).json({ error: "Character not found" });
            }

            const submittedLocationIds = locations
                .map((location) => location.id)
                .filter((id) => id && String(id) !== '0')
                .map((id) => String(id));

            if (submittedLocationIds.length > 0) {
                const { error: deleteMissingError } = await supabase
                    .from('locations')
                    .delete()
                    .eq('char_id', characterId)
                    .not('id', 'in', `(${submittedLocationIds.join(',')})`);

                if (deleteMissingError) {
                    console.error("Supabase delete error for missing locations:", deleteMissingError);
                    return res.status(500).json({ error: "Failed to remove stale character locations" });
                }
            } else {
                const { error: deleteAllError } = await supabase
                    .from('locations')
                    .delete()
                    .eq('char_id', characterId);

                if (deleteAllError) {
                    console.error("Supabase delete error for locations:", deleteAllError);
                    return res.status(500).json({ error: "Failed to clear character locations" });
                }
            }

            for (const location of locations) {
                if (location.id && String(location.id) !== '0') {
                    const { error: locationError } = await supabase
                        .from('locations')
                        .update({
                            name: location.name,
                            relation: location.relation,
                            background: location.background,
                        })
                        .eq('id', location.id)
                        .eq('char_id', characterId);

                    if (locationError) {
                        console.error("Supabase update error for location:", locationError);
                        return res.status(500).json({ error: "Failed to update character location" });
                    }
                }
                else {
                    const { error: locationError } = await supabase
                        .from('locations')
                        .insert([{
                            char_id: characterId,
                            name: location.name,
                            relation: location.relation,
                            background: location.background,
                        }]);

                    if (locationError) {
                        console.error("Supabase insert error for location:", locationError);
                        return res.status(500).json({ error: "Failed to upload character location" });
                    }
                }
            }

            const { data: savedCharacter, error: savedCharacterError } = await supabase
                .from('characters')
                .select()
                .eq('id', characterId)
                .eq('user_id', user_id)
                .single();

            if (savedCharacterError) {
                console.error("Supabase select error for updated character:", savedCharacterError);
                return res.status(500).json({ error: "Failed to fetch updated character" });
            }

            const { data: savedLocations, error: savedLocationsError } = await supabase
                .from('locations')
                .select()
                .eq('char_id', characterId);

            if (savedLocationsError) {
                console.error("Supabase select error for updated character locations:", savedLocationsError);
                return res.status(500).json({ error: "Failed to fetch updated character locations" });
            }

            return res.json({
                message: "Character updated successfully",
                char_id: characterId,
                locations: savedLocations,
                character: { ...savedCharacter, locations: savedLocations },
            });
        }

        const { characterRow: characterData, locations } = prepareCharacterInsert(req.body, user_id);

        const { data, error } = await supabase
            .from('characters')
<<<<<<< HEAD
            .insert([{ 
                user_id, 
                name: characterData.name, 
                gender: characterData.gender,
                level: characterData.level,
                type: characterData.type,
                physical_description: characterData.physicalDescription,
                background: characterData.background,
                image_url: characterData.image_url,
                image_path: characterData.image_path,
                alignment: characterData.alignment,
                hp: characterData.hp,
                classes: characterData.classes,
                titles: characterData.titles,
                races: characterData.races,
                str: characterData.AS.strength,
                dex: characterData.AS.dexterity,
                con: characterData.AS.constitution,
                int: characterData.AS.intelligence,
                wis: characterData.AS.wisdom,
                cha: characterData.AS.charisma
            }])
=======
            .insert(characterData)
>>>>>>> 82a74b9764eb2aae48825a672bb7ed9d2bc2b184
            .select()
            .single();
        if (error) {
            console.error("Supabase insert error:", error);
            return res.status(500).json({ error: "Failed to upload character" });
        }
        const char_id = data.id;

        for (const location of locations) {
            const { data: locationData, error: locationError } = await supabase
                .from('locations')
                .insert([{
                    char_id: data.id, name: location.name, relation: location.relation, background: location.background, 
                }])
                .select()
                .single();
            if (locationError) {
                console.error("Supabase insert error for location:", locationError);
                return res.status(500).json({ error: "Failed to upload character location" });
            }
            location.id = locationData.id; // assign the generated id back to the location object
        }

        const { data: savedLocations, error: savedLocationsError } = await supabase
            .from('locations')
            .select()
            .eq('char_id', char_id);

        if (savedLocationsError) {
            console.error("Supabase select error for new character locations:", savedLocationsError);
            return res.status(500).json({ error: "Failed to fetch character locations" });
        }

        return res.status(201).json({
            message: "Character uploaded successfully",
            char_id,
            locations: savedLocations,
            character: { ...data, locations: savedLocations },
        });
    } catch (error) {
        console.error("Error in upload_character function:", error);
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}

export async function get_character_list(req, res) {
    const user_id = req.user.id;
    try {
        const { data: char_data, error } = await supabase
            .from('characters')
            .select()
            .eq('user_id', user_id);
        if (error) {
            console.error("Supabase select error:", error);
            return res.status(500).json({ error: "Failed to fetch characters" });
        }

        const processed_char_data = [];
        let temp;
        for (const char of char_data) {
            temp = { ...char };
            processed_char_data.push(temp);
        }
        return res.json({ characters: processed_char_data });
    } catch (error) {
        console.error("Error in get_character_list function:", error);
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}

export async function get_char_locations(req, res) {
    const char_id = req.params.charId || req.body.char_id;
    const character = await checkCharacterAccess(supabase, char_id, req.user.id);
    if (!character) {
        return res.status(403).json({ error: "User does not have access to this character" });
    }

    try {
        const {data: chars_user_id, error } = await supabase
            .from('characters')
            .select('user_id')
            .eq('id',char_id);
        if (error) {
            console.error("Supabase select error for user ID:", error);
            return res.status(500).json({ error: "Failed to fetch character locations" });
        }

        if(req.user.id != chars_user_id[0].user_id){
            console.error("Supabase select error for user ID:", error);
            return res.status(401).json({ error: "Failed to Authorize" });
        }

        const { data: location_data, location_error } = await supabase
            .from('locations')
            .select()
            .eq('char_id', char_id);
        if (location_error) {
            console.error("Supabase select error for locations:", location_error);
            return res.status(500).json({ error: "Failed to fetch character locations" });
        }
        return res.json({ locations: location_data });
    } catch (error) {
        console.error("Error in get_char_locations function:", error);
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}

export async function delete_character(req, res) {
    const char_id = req.params.charId || req.body.char_id;
    const character = await checkCharacterAccess(supabase, char_id, req.user.id);
    if (!character) {
        return res.status(403).json({ error: "User does not have access to this character" });
    }

    try {
        const { data, error } = await supabase
            .from('characters')
            .delete()
            .eq('id', char_id);
        if (error) {
            console.error("Supabase delete error:", error);
            return res.status(500).json({ error: "Failed to delete character" });
        }
        const { data: locationData, error: locationError } = await supabase
            .from('locations')
            .delete()
            .eq('char_id', char_id);
        if (locationError) {
            console.error("Supabase delete error for locations:", locationError);
            return res.status(500).json({ error: "Failed to delete character locations" });
        }
        return res.json({ message: "Character deleted successfully" });
    } catch (error) {
        console.error("Error in delete_character function:", error);
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}