import api from '../../api';

//backend will handle all generation
//seperate generatioin for different fields

//front end will determine if its neccesary to generate a field based on user input and send that to the backend

type characterInfo = {
    name: string,
    gender: string,
    type: string,
    physicalDescription: string,
    background: string, 
    AS:{
        strength: number,
        dexterity: number,
        constitution: number,
        intelligence: number,
        wisdom: number,
        charisma: number,
    },
    hp: number,
    level: number,
    alignment: string,
    classes: string[],
    titles: string[],
    races: string[],
    locations: {
        name: string,
        relation: string,
        background: string,
    }[],
}

export async function generate_stats(
    char: characterInfo
) {
    const updatedChar = { ...char };
    //front end will roll stats, backend will determine extra AS points
    for (const stat in updatedChar.AS) {
        if (updatedChar.AS[stat as keyof typeof updatedChar.AS] <= 3) {
            updatedChar.AS[stat as keyof typeof updatedChar.AS] = Math.floor(Math.random() * 14) + 4;
        }
    }  
    const ASbonuses =
        updatedChar.level > 19 ? 5 :
        updatedChar.level > 16 ? 4 :
        updatedChar.level > 12 ? 3 :
        updatedChar.level > 8 ? 2 :
        updatedChar.level > 4 ? 1 :
        0

    //need to do hp too if less than max hp for level and class
    //class shouldnt be empty since gen background will run first
    if (updatedChar.hp === 0 && updatedChar.level > 0) {
        if (updatedChar.classes.includes("barbarian")) {
            updatedChar.hp = 12 + (updatedChar.level - 1) * ((Math.floor(Math.random() * 11) + 1) + updatedChar.AS.constitution);
        }
        else if (updatedChar.classes.includes("fighter") || updatedChar.classes.includes("paladin") || updatedChar.classes.includes("ranger")) {
            updatedChar.hp = 10 + (updatedChar.level - 1) * ((Math.floor(Math.random() * 9) + 1) + updatedChar.AS.constitution);
        }
        else if (updatedChar.classes.includes("cleric") || updatedChar.classes.includes("druid") || updatedChar.classes.includes("monk") || updatedChar.classes.includes("rogue") || updatedChar.classes.includes("warlock")) {
            updatedChar.hp = 8 + (updatedChar.level - 1) * ((Math.floor(Math.random() * 7) + 1) + updatedChar.AS.constitution);
        }
        else if (updatedChar.classes.includes("bard") || updatedChar.classes.includes("sorcerer") || updatedChar.classes.includes("wizard")) {
            updatedChar.hp = 6 + (updatedChar.level - 1) * ((Math.floor(Math.random() * 5) + 1) + updatedChar.AS.constitution);
        }
    }

    if (ASbonuses > 0) {
        try {
            const response = await api.post('/api/generate/stats', {
                stats: char.AS,
                ASbonuses: ASbonuses,
                classes: char.classes,
            });
            updatedChar.AS = response.data.AS;
            console.log("Character update after stats generation:", updatedChar);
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
        const response = await api.post('/api/generate/background', {
            background: char.background,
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

export function generate_appearance(
    char: characterInfo
) {
    const updatedChar = { ...char };
    //front end will handle appearance generation for now, backend can be added later if needed for more complex generation or to add more details to the description
}