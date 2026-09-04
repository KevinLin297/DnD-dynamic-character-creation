export function prepareCharacterInsert(characterData, userId) {
    const { locations = [], ...characterRow } = characterData;

    return {
        characterRow: { ...characterRow, user_id: userId },
        locations,
    };
}
