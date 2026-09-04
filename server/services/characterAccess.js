export async function checkCharacterAccess(supabase, characterId, userId) {

    if (userId === 0) {
        throw new Error("User ID cannot be zero.");
    }
    if (!characterId) {
        throw new Error("Character ID must be provided.");
    }
    if (!userId) {
        throw new Error("User ID must be provided.");
    }

    if (characterId === 0 || characterId === '0') {
        //submitting new character into db
        return null;
    }

    try {
        const { data, error } = await supabase
            .from('characters')
            .select('id, user_id')
            .eq('id', characterId)
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            console.error("Supabase select error:", error);
            throw error;
        }

        return data;
    } catch (error) {
        console.error("Error in checkCharacterAccess function:", error);
        throw error;
    }

}