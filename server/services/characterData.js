export const NPC_TYPES = ['Non-Player Enemy', 'Non-Player Neutral', 'Non-Player Ally'];

const CHARACTER_FIELDS = [
    'name', 'gender', 'physical_description', 'background', 'image_url', 'image_path',
    'str', 'dex', 'con', 'int', 'wis', 'cha', 'hp', 'level', 'alignment',
    'classes', 'titles', 'races',
];

export function isPlayer(type) {
    return (type ?? 'Player') === 'Player';
}

export function prepareCharacterInsert(characterData, userId, expectedType = null, existingType = null) {
    if (!characterData || typeof characterData !== 'object' || Array.isArray(characterData)) {
        throw new TypeError('Character must be an object');
    }

    const suppliedType = characterData.type;
    const type = suppliedType ?? existingType ?? (expectedType === 'npc' ? null : 'Player');
    if (expectedType === 'player' && type !== 'Player') {
        throw new TypeError('Player characters must have type Player');
    }
    if (expectedType === 'npc' && !NPC_TYPES.includes(type)) {
        throw new TypeError('NPC type must be Non-Player Enemy, Neutral, or Ally');
    }
    if (type !== 'Player' && !NPC_TYPES.includes(type)) {
        throw new TypeError('Invalid character type');
    }

    const locations = characterData.locations ?? [];
    if (!Array.isArray(locations) || locations.some(location =>
        !location || typeof location !== 'object' || Array.isArray(location) ||
        ['name', 'relation', 'background'].some(field =>
            location[field] !== undefined && typeof location[field] !== 'string') ||
        (location.id !== undefined && location.id !== null &&
            !/^[a-zA-Z0-9-]+$/.test(String(location.id))))) {
        throw new TypeError('Locations must be an array of valid location objects');
    }

    const characterRow = { type, user_id: userId };
    for (const field of CHARACTER_FIELDS) {
        if (characterData[field] !== undefined) characterRow[field] = characterData[field];
    }

    return {
        characterRow,
        locations: locations.map(({ id, name, relation, background }) => ({ id, name, relation, background })),
    };
}
