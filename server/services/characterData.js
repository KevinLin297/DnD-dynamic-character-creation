export function prepareCharacterInsert(characterData, userId) {
    const { 
            id: _ignoredId,
            user_id: _ignoredUserId,
            locations = [],
            ...characterRow 
        } = characterData;

    return {
        characterRow: { ...characterRow, user_id: userId },
        locations,
    };
}
