import api from '../../api';
import type { characterInfo } from "../components/character_info";

//backend will handle all generation
//seperate generatioin for different fields

//front end will determine if its neccesary to generate a field based on user input and send that to the backend

export async function generate_stats(
    char: characterInfo
) {
    const updatedChar = { 
        ...char,
        classes: [...char.classes],
        titles: [...char.titles],
        races: [...char.races],
        locations: [...char.locations],
    };
    //front end will roll stats, backend will determine extra AS points
    for (const stat of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const) {
        if (updatedChar[stat] <= 3) {
            updatedChar[stat] = Math.floor(Math.random() * 14) + 4;
        }
    }

    if (updatedChar.level === 0 && updatedChar.classes.length ===1) {
        updatedChar.level = 1;
    }
    else if (updatedChar.level === 0 && updatedChar.classes.length > 1) {
        updatedChar.level = 2;
    }


    const ASbonuses =
        updatedChar.level > 19 ? 5 :
        updatedChar.level > 16 ? 4 :
        updatedChar.level > 12 ? 3 :
        updatedChar.level > 8 ? 2 :
        updatedChar.level > 4 ? 1 :
        0


    const constbonus = Math.floor((updatedChar.con - 10) / 2);
    //need to do hp too if less than max hp for level and class
    //class shouldnt be empty since gen background will run first
    if (updatedChar.hp === 0 && updatedChar.level > 0) {
        if (updatedChar.classes.includes("Barbarian")) {
            updatedChar.hp = 12 + constbonus;
            for (let i = 1; i < updatedChar.level; i++) {
                updatedChar.hp += (Math.floor(Math.random() * 12) + 1) + constbonus;
            }
        }
        else if (updatedChar.classes.includes("Fighter") || updatedChar.classes.includes("Paladin") || updatedChar.classes.includes("Ranger")) {
            updatedChar.hp = 10 + constbonus;
            for (let i = 1; i < updatedChar.level; i++) {
                updatedChar.hp += (Math.floor(Math.random() * 10) + 1) + constbonus;
            }
        }
        else if (updatedChar.classes.includes("Cleric") || updatedChar.classes.includes("Druid") || updatedChar.classes.includes("Monk") || updatedChar.classes.includes("Rogue") || updatedChar.classes.includes("Warlock")) {
            updatedChar.hp = 8 + constbonus;
            for (let i = 1; i < updatedChar.level; i++) {
                updatedChar.hp += (Math.floor(Math.random() * 8) + 1) + constbonus;
            }
        }
        else if (updatedChar.classes.includes("Bard") || updatedChar.classes.includes("Sorcerer") || updatedChar.classes.includes("Wizard")) {
            updatedChar.hp = 6 + constbonus;
            for (let i = 1; i < updatedChar.level; i++) {
                updatedChar.hp += (Math.floor(Math.random() * 6) + 1) + constbonus;
            }
        }
    }

    if (ASbonuses > 0) {
        try {
            const response = await api.post('/api/characters/generation/stats', {
                stats: {
                    str: updatedChar.str,
                    dex: updatedChar.dex,
                    con: updatedChar.con,
                    int: updatedChar.int,
                    wis: updatedChar.wis,
                    cha: updatedChar.cha,
                },
                ASbonuses: ASbonuses,
                classes: updatedChar.classes,
            });
            Object.assign(updatedChar, response.data);
            // console.log("Character update after stats generation:", updatedChar);
            return updatedChar;
        } catch (error) {
            console.error('Error generating character:', error);
            throw error;
        }
    } else {
        return updatedChar;
    }
}

export async function generate_background(
    char: characterInfo
) {
    const updatedChar = { ...char };
    
    try {
        const response = await api.post('/api/characters/generation/background', {
            str: char.str,
            dex: char.dex,
            con: char.con,
            int: char.int,
            wis: char.wis,
            cha: char.cha,
            background: char.background,
            physical_description: char.physical_description,
            locations: char.locations,
            name: char.name,
            gender: char.gender,
            titles: char.titles,
            races: char.races,
            type: char.type,
            classes: char.classes,
            alignment: char.alignment,
        });
        updatedChar.gender = response.data.gender;
        updatedChar.background = response.data.background;
        updatedChar.physical_description = response.data.physical_description;
        updatedChar.locations = response.data.locations;
        updatedChar.alignment = response.data.alignment;
        updatedChar.type = response.data.type;
        updatedChar.classes = response.data.classes;
        updatedChar.races = response.data.races;
        updatedChar.titles = response.data.titles;
        updatedChar.name = response.data.name;
        // console.log("Character update after background generation:", updatedChar);
        return updatedChar;
    } catch (error) {
        console.error('Error generating character:', error);
        throw error;
    }
}

export async function generate_appearance(
    char: characterInfo
) {
    const updatedChar = { ...char };
    try {
        const response = await api.post('/api/characters/generation/appearance', {
            physical_description: char.physical_description,
            background: char.background,
            locations: char.locations,
            name: char.name,
            classes: char.classes,
            gender: char.gender,
            titles: char.titles,
            races: char.races,
            type: char.type,
            alignment: char.alignment,
        });
        updatedChar.image_url = response.data.image_url;
        updatedChar.image_path = response.data.image_path;
        console.log("Image generated:", updatedChar.image_url);
    } catch (error) {
        console.error('Error generating character:', error);
        throw error;
    }
    return updatedChar;
}
